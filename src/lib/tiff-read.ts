// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads baseline TIFF: the format scanners and faxes write and no browser decodes. Strips only,
// 8-bit samples, no tiles and no CCITT fax compression — those are refused with a reason rather
// than half-decoded into a wrong picture.

export type TiffResult = { ok: true; width: number; height: number; rgba: Uint8ClampedArray } | { ok: false; message: string };

/** Above this the tab is in trouble; a scanned page is well under it. */
export const MAX_TIFF_PIXELS = 40_000_000;

interface Entry {
  tag: number;
  type: number;
  count: number;
  /** Offset from the start of the file to the values. */
  valueAt: number;
}

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 };

/** "II" or "MM" at the front; nothing else is a TIFF. */
export function isTiff(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false;
  const order = String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0);
  if (order === 'II') return bytes[2] === 42 && bytes[3] === 0;
  if (order === 'MM') return bytes[2] === 0 && bytes[3] === 42;
  return false;
}

/** Every numeric value of a tag, wherever the directory put it. */
function values(view: DataView, entry: Entry, little: boolean): number[] {
  const size = TYPE_SIZE[entry.type] ?? 1;
  const out: number[] = [];
  for (let index = 0; index < entry.count; index += 1) {
    const at = entry.valueAt + index * size;
    if (at + size > view.byteLength) break;
    if (entry.type === 3) out.push(view.getUint16(at, little));
    else if (entry.type === 1) out.push(view.getUint8(at));
    else out.push(view.getUint32(at, little));
  }
  return out;
}

function packBits(data: Uint8Array, expected: number): Uint8Array {
  const out = new Uint8Array(expected);
  let read = 0;
  let write = 0;
  while (read < data.length && write < expected) {
    const header = ((data[read] ?? 0) << 24) >> 24; // signed byte
    read += 1;
    if (header >= 0) {
      for (let index = 0; index < header + 1 && write < expected; index += 1) {
        out[write] = data[read] ?? 0;
        write += 1;
        read += 1;
      }
    } else if (header !== -128) {
      const value = data[read] ?? 0;
      read += 1;
      for (let index = 0; index < 1 - header && write < expected; index += 1) {
        out[write] = value;
        write += 1;
      }
    }
  }
  return out;
}

/** TIFF's LZW: MSB-first codes, 9–12 bits, width growing one code early. */
function lzw(data: Uint8Array, expected: number): Uint8Array {
  const out = new Uint8Array(expected);
  let outLength = 0;
  let bitBuffer = 0;
  let bitCount = 0;
  let position = 0;

  let table: number[][] = [];
  const reset = () => {
    table = [];
    for (let code = 0; code < 256; code += 1) table.push([code]);
    table.push([]); // 256: clear
    table.push([]); // 257: end of information
  };
  reset();
  let width = 9;
  let previous: number[] | null = null;

  while (outLength < expected) {
    while (bitCount < width) {
      if (position >= data.length) return out;
      bitBuffer = ((bitBuffer << 8) | (data[position] ?? 0)) & 0xffffff;
      position += 1;
      bitCount += 8;
    }
    const code = (bitBuffer >>> (bitCount - width)) & ((1 << width) - 1);
    bitCount -= width;

    if (code === 256) {
      reset();
      width = 9;
      previous = null;
      continue;
    }
    if (code === 257) break;

    const entry: number[] = code < table.length ? (table[code] ?? []) : previous ? [...previous, previous[0] ?? 0] : [];
    if (entry.length === 0) break;
    for (const byte of entry) {
      if (outLength >= expected) break;
      out[outLength] = byte;
      outLength += 1;
    }
    if (previous) {
      table.push([...previous, entry[0] ?? 0]);
      if (table.length + 1 >= 1 << width && width < 12) width += 1;
    }
    previous = entry;
  }
  return out;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function decodeTiff(bytes: Uint8Array): Promise<TiffResult> {
  if (!isTiff(bytes)) return { ok: false, message: 'That file is not a TIFF image.' };
  const little = bytes[0] === 0x49;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const read16 = (at: number) => view.getUint16(at, little);
  const read32 = (at: number) => view.getUint32(at, little);

  const ifd = read32(4);
  if (ifd + 2 > bytes.length) return { ok: false, message: 'That TIFF has no usable image directory.' };

  const count = read16(ifd);
  const entries = new Map<number, Entry>();
  for (let index = 0; index < count; index += 1) {
    const at = ifd + 2 + index * 12;
    if (at + 12 > bytes.length) break;
    const type = read16(at + 2);
    const length = read32(at + 4);
    const inline = at + 8;
    // Values that fit in four bytes sit inside the entry, so the directory is self-contained.
    const fits = (TYPE_SIZE[type] ?? 1) * length <= 4;
    entries.set(read16(at), { tag: read16(at), type, count: length, valueAt: fits ? inline : read32(inline) });
  }

  const numbers = (tag: number): number[] => {
    const entry = entries.get(tag);
    return entry ? values(view, entry, little) : [];
  };
  const one = (tag: number): number | undefined => numbers(tag)[0];

  const width = one(256) ?? 0;
  const height = one(257) ?? 0;
  if (width <= 0 || height <= 0) return { ok: false, message: 'That TIFF does not declare a picture size.' };
  if (width * height > MAX_TIFF_PIXELS) {
    return { ok: false, message: `That TIFF is ${width}×${height}. The reader stops at 40 megapixels, so the page stays responsive.` };
  }

  const compression = one(259) ?? 1;
  const photometric = one(262) ?? 2;
  const samples = one(277) ?? 1;
  const bits = (numbers(258)[0] ?? 8);
  const planar = one(284) ?? 1;
  const predictor = one(317) ?? 1;
  const rowsPerStrip = one(278) ?? height;

  if (entries.has(322) || entries.has(324)) {
    return { ok: false, message: 'That TIFF stores its picture in tiles, which this reader does not handle.' };
  }
  if (planar === 2) {
    return { ok: false, message: 'That TIFF stores each colour channel separately, which this reader does not handle.' };
  }
  if (bits !== 8) {
    return {
      ok: false,
      message: `That TIFF uses ${bits}-bit samples, usually a fax-style scan. Save it as an 8-bit or colour TIFF first.`,
    };
  }
  if (![1, 5, 8, 32946, 32773].includes(compression)) {
    return { ok: false, message: `That TIFF uses compression ${compression}, which this reader does not decode.` };
  }
  if (![0, 1, 2, 3].includes(photometric)) {
    return { ok: false, message: `That TIFF uses colour model ${photometric}, which this reader does not handle.` };
  }

  const offsets = numbers(273);
  const lengths = numbers(279);
  if (offsets.length === 0) return { ok: false, message: 'That TIFF has no image data.' };

  const rowBytes = Math.ceil((width * samples * 8) / 8);
  const expected = rowBytes * height;
  const pixels = new Uint8Array(expected);
  let written = 0;

  for (let strip = 0; strip < offsets.length; strip += 1) {
    const start = offsets[strip] ?? 0;
    const length = lengths[strip] ?? bytes.length - start;
    if (start + length > bytes.length) {
      return { ok: false, message: 'That TIFF is truncated: a strip points past the end of the file.' };
    }
    const raw = bytes.subarray(start, start + length);
    const rowsInStrip = Math.min(rowsPerStrip, height - strip * rowsPerStrip);
    const stripSize = Math.min(expected - written, rowBytes * rowsInStrip);

    let decoded: Uint8Array;
    try {
      if (compression === 1) decoded = raw.subarray(0, stripSize);
      else if (compression === 32773) decoded = packBits(raw, stripSize);
      else if (compression === 5) decoded = lzw(raw, stripSize);
      else decoded = await inflate(raw);
    } catch {
      return { ok: false, message: 'That TIFF could not be decompressed; the file is damaged or uses an unsupported variant.' };
    }
    if (decoded.length < stripSize) {
      return { ok: false, message: 'That TIFF is incomplete: a strip decoded to fewer bytes than it declares.' };
    }

    pixels.set(decoded.subarray(0, stripSize), written);
    written += stripSize;
    if (written >= expected) break;
  }

  if (predictor === 2) {
    // Horizontal differencing: each sample is stored as its difference from the one before it.
    for (let y = 0; y < height; y += 1) {
      const row = y * rowBytes;
      for (let x = samples; x < rowBytes; x += 1) {
        pixels[row + x] = ((pixels[row + x] ?? 0) + (pixels[row + x - samples] ?? 0)) & 0xff;
      }
    }
  }

  const palette = numbers(320);
  const planes = palette.length / 3;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const at = index * 4;
    if (photometric === 3) {
      const entry = pixels[index] ?? 0;
      rgba[at] = (palette[entry] ?? 0) >> 8;
      rgba[at + 1] = (palette[planes + entry] ?? 0) >> 8;
      rgba[at + 2] = (palette[planes * 2 + entry] ?? 0) >> 8;
      rgba[at + 3] = 255;
      continue;
    }
    if (samples >= 3) {
      const source = index * samples;
      rgba[at] = pixels[source] ?? 0;
      rgba[at + 1] = pixels[source + 1] ?? 0;
      rgba[at + 2] = pixels[source + 2] ?? 0;
      rgba[at + 3] = samples >= 4 ? (pixels[source + 3] ?? 255) : 255;
      continue;
    }
    // Photometric 0 (WhiteIsZero) stores 0 as white, so the samples are inverted.
    const value = photometric === 0 ? 255 - (pixels[index] ?? 0) : (pixels[index] ?? 0);
    rgba[at] = value;
    rgba[at + 1] = value;
    rgba[at + 2] = value;
    rgba[at + 3] = 255;
  }

  return { ok: true, width, height, rgba };
}
