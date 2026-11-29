// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads .ico containers: icons carry several sizes, and browsers pick one without telling us
// which. Parsing the directory here lets the image tools use the largest picture every time.
// Pure: the PNG half needs a browser decoder, so it is handed back as bytes.

export interface IcoEntry {
  width: number;
  height: number;
  /** Bits per pixel as the directory claims; 32 for a PNG entry. */
  bitDepth: number;
  offset: number;
  length: number;
  kind: 'png' | 'dib';
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function isPng(bytes: Uint8Array, offset: number): boolean {
  return PNG_SIGNATURE.every((byte, index) => bytes[offset + index] === byte);
}

/** The directory, or null when this is not an ICO/CUR file. */
export function readIcoDirectory(bytes: Uint8Array): IcoEntry[] | null {
  if (bytes.length < 22) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(0, true) !== 0) return null;
  const type = view.getUint16(2, true);
  if (type !== 1 && type !== 2) return null;
  const count = view.getUint16(4, true);
  if (count === 0 || bytes.length < 6 + count * 16) return null;

  const entries: IcoEntry[] = [];
  for (let index = 0; index < count; index += 1) {
    const base = 6 + index * 16;
    // A zero in the width or height byte means 256: the field is one byte wide.
    const width = bytes[base] === 0 ? 256 : (bytes[base] ?? 0);
    const height = bytes[base + 1] === 0 ? 256 : (bytes[base + 1] ?? 0);
    const bitDepth = view.getUint16(base + 6, true);
    const length = view.getUint32(base + 8, true);
    const offset = view.getUint32(base + 12, true);
    if (length === 0 || offset + length > bytes.length) continue;
    entries.push({ width, height, bitDepth, offset, length, kind: isPng(bytes, offset) ? 'png' : 'dib' });
  }
  return entries.length > 0 ? entries : null;
}

/** Largest picture wins; bit depth is the tie-breaker, since a bigger one can carry alpha. */
export function bestIcoEntry(entries: IcoEntry[]): IcoEntry | null {
  let best: IcoEntry | null = null;
  for (const entry of entries) {
    if (!best) {
      best = entry;
      continue;
    }
    const area = entry.width * entry.height;
    const bestArea = best.width * best.height;
    if (area > bestArea || (area === bestArea && entry.bitDepth > best.bitDepth)) best = entry;
  }
  return best;
}

export function icoEntryBytes(bytes: Uint8Array, entry: IcoEntry): Uint8Array {
  return bytes.subarray(entry.offset, entry.offset + entry.length);
}

export type DibResult = { ok: true; width: number; height: number; rgba: Uint8ClampedArray } | { ok: false; message: string };

/**
 * Decodes the uncompressed DIB inside an old-style icon entry. The stored height is doubled
 * because the AND mask below the pixels is counted as part of it.
 */
export function decodeIcoDib(data: Uint8Array): DibResult {
  if (data.length < 40) return { ok: false, message: 'That icon entry is too small to contain an image.' };
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const headerSize = view.getUint32(0, true);
  if (headerSize < 40 || headerSize > data.length) return { ok: false, message: 'That icon entry has an unknown header.' };
  const width = view.getInt32(4, true);
  const storedHeight = Math.abs(view.getInt32(8, true));
  const bitCount = view.getUint16(14, true);
  const compression = view.getUint32(16, true);
  const height = Math.floor(storedHeight / 2);
  if (width <= 0 || height <= 0 || width > 1024 || height > 1024) {
    return { ok: false, message: 'That icon entry has unusable dimensions.' };
  }
  if (compression !== 0) return { ok: false, message: 'That icon entry is compressed; only plain icons are read.' };
  if (![1, 4, 8, 24, 32].includes(bitCount)) {
    return { ok: false, message: `That icon uses ${bitCount}-bit colour, which this reader does not decode.` };
  }

  const paletteCount = bitCount <= 8 ? Math.max(2, 1 << bitCount) : 0;
  const paletteOffset = headerSize;
  const palette = new Uint8Array(paletteCount * 4);
  palette.set(data.subarray(paletteOffset, Math.min(data.length, paletteOffset + palette.length)));

  const pixelOffset = paletteOffset + palette.length;
  const rowStride = Math.ceil((width * bitCount) / 32) * 4;
  const needed = pixelOffset + rowStride * height;
  if (needed > data.length) return { ok: false, message: 'That icon entry is truncated.' };

  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    // DIB rows run bottom-up, and icons keep their own top row last.
    const row = pixelOffset + (height - 1 - y) * rowStride;
    for (let x = 0; x < width; x += 1) {
      const target = (y * width + x) * 4;
      if (bitCount <= 8) {
        const bitIndex = x * bitCount;
        const byte = data[row + (bitIndex >> 3)] ?? 0;
        const shift = 8 - bitCount - (bitIndex & 7);
        const paletteIndex = (byte >> shift) & ((1 << bitCount) - 1);
        rgba[target] = palette[paletteIndex * 4 + 2] ?? 0;
        rgba[target + 1] = palette[paletteIndex * 4 + 1] ?? 0;
        rgba[target + 2] = palette[paletteIndex * 4] ?? 0;
        rgba[target + 3] = 255;
        continue;
      }
      const pixel = row + x * (bitCount / 8);
      rgba[target] = data[pixel + 2] ?? 0;
      rgba[target + 1] = data[pixel + 1] ?? 0;
      rgba[target + 2] = data[pixel] ?? 0;
      rgba[target + 3] = bitCount === 32 ? (data[pixel + 3] ?? 255) : 255;
    }
  }
  return { ok: true, width, height, rgba };
}
