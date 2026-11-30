// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads and removes the metadata a photo carries before it is published: EXIF in a JPEG, text
// chunks in a PNG. Removing whole segments is lossless — the picture bytes are untouched.

export interface MetadataTag {
  label: string;
  value: string;
}

export interface MetadataReport {
  kind: 'jpeg' | 'png';
  tags: MetadataTag[];
  /** Names of the segments or chunks that a strip would remove. */
  removable: string[];
  hasLocation: boolean;
}

const TAG_NAMES: Record<number, string> = {
  0x010e: 'Description',
  0x010f: 'Camera make',
  0x0110: 'Camera model',
  0x0112: 'Orientation',
  0x011a: 'X resolution',
  0x011b: 'Y resolution',
  0x0128: 'Resolution unit',
  0x0131: 'Software',
  0x0132: 'Last modified',
  0x013b: 'Artist',
  0x8298: 'Copyright',
  0x8769: 'Exif directory',
  0x8825: 'GPS directory',
  0x9003: 'Taken at',
  0xa002: 'Pixel width',
  0xa003: 'Pixel height',
  0xa434: 'Lens',
};

const GPS_NAMES: Record<number, string> = {
  0: 'GPS version',
  1: 'GPS latitude reference',
  2: 'GPS latitude',
  3: 'GPS longitude reference',
  4: 'GPS longitude',
  5: 'GPS altitude reference',
  6: 'GPS altitude',
  29: 'GPS date',
};

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8;
}

export function isPng(bytes: Uint8Array): boolean {
  return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

/** Segment walking for JPEG: each marker carries a two-byte length that includes itself. */
function jpegSegments(bytes: Uint8Array): { marker: number; start: number; length: number }[] {
  const segments: { marker: number; start: number; length: number }[] = [];
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) break;
    const marker = bytes[at + 1] ?? 0;
    // Standalone markers carry no length field.
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      at += 2;
      continue;
    }
    const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
    if (length < 2) break;
    segments.push({ marker, start: at, length: length + 2 });
    if (marker === 0xda) break; // start of scan: the rest is picture data
    at += length + 2;
  }
  return segments;
}

function ascii(bytes: Uint8Array, at: number, length: number): string {
  return new TextDecoder('latin1').decode(bytes.subarray(at, at + length)).replace(/\0+$/, '').trim();
}

/** EXIF is a TIFF header inside the APP1 payload, so the byte order comes from the TIFF header. */
function readExif(bytes: Uint8Array, start: number, length: number): MetadataTag[] {
  const tags: MetadataTag[] = [];
  // `start` points at "Exif\0\0"; the TIFF header begins six bytes later.
  const base = start + 6;
  if (base + 8 > start + length) return tags;
  const order = String.fromCharCode(bytes[base] ?? 0, bytes[base + 1] ?? 0);
  const little = order === 'II';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);

  try {
    if (u16(base + 2) !== 42) return tags;
    const readIfd = (ifdAt: number, names: Record<number, string>, prefix = ''): number => {
      const count = u16(ifdAt);
      let subIfd = 0;
      for (let index = 0; index < count; index += 1) {
        const entry = ifdAt + 2 + index * 12;
        const tag = u16(entry);
        const type = u16(entry + 2);
        const items = u32(entry + 4);
        const valueAt = items * (type === 3 ? 2 : 1) > 4 ? u32(entry + 8) + base : entry + 8;
        if (tag === 0x8769 || tag === 0x8825) {
          subIfd = u32(entry + 8) + base;
          continue;
        }
        const label = names[tag];
        if (!label) continue;
        if (type === 2) tags.push({ label: `${prefix}${label}`, value: ascii(bytes, valueAt, Math.min(items, 64)) });
        else if (type === 3) tags.push({ label: `${prefix}${label}`, value: String(u16(valueAt)) });
        else if (type === 4) tags.push({ label: `${prefix}${label}`, value: String(u32(valueAt)) });
      }
      return subIfd;
    };

    const exifIfd = readIfd(base + u32(base + 4), TAG_NAMES);
    if (exifIfd > 0) readIfd(exifIfd, TAG_NAMES, 'Exif: ');
    const gpsAt = (() => {
      // The GPS pointer lives in IFD0, so it is read again rather than remembered twice.
      const count = u16(base + u32(base + 4));
      for (let index = 0; index < count; index += 1) {
        const entry = base + u32(base + 4) + 2 + index * 12;
        if (u16(entry) === 0x8825) return u32(entry + 8) + base;
      }
      return 0;
    })();
    if (gpsAt > 0) readIfd(gpsAt, GPS_NAMES, 'GPS: ');
  } catch {
    // A damaged EXIF block is not worth failing the whole read over.
  }
  return tags;
}

/** PNG text chunks are the usual carrier of "made with" and GPS strings. */
const PNG_TEXT_CHUNKS = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf']);

export function readMetadata(bytes: Uint8Array): MetadataReport | null {
  if (isJpeg(bytes)) {
    const segments = jpegSegments(bytes);
    const tags: MetadataTag[] = [];
    const removable: string[] = [];
    for (const segment of segments) {
      if (segment.marker === 0xe1) {
        const isExif = ascii(bytes, segment.start + 4, 4) === 'Exif';
        removable.push(isExif ? 'EXIF block' : 'XMP / other APP1 block');
        if (isExif) tags.push(...readExif(bytes, segment.start + 4, segment.length - 4));
      }
      if (segment.marker === 0xed) removable.push('Photoshop (IPTC) block');
      if (segment.marker === 0xee) removable.push('Adobe APP14 block');
      if (segment.marker === 0xfe) removable.push('Comment');
    }
    return { kind: 'jpeg', tags, removable, hasLocation: tags.some((tag) => tag.label.startsWith('GPS:')) };
  }

  if (isPng(bytes)) {
    const tags: MetadataTag[] = [];
    const removable: string[] = [];
    let at = 8;
    while (at + 8 <= bytes.length) {
      const length = ((bytes[at] ?? 0) << 24) | ((bytes[at + 1] ?? 0) << 16) | ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
      const type = ascii(bytes, at + 4, 4);
      const dataAt = at + 8;
      if (PNG_TEXT_CHUNKS.has(type)) {
        removable.push(`${type} chunk`);
        const text = ascii(bytes, dataAt, Math.min(length, 160));
        const separator = text.indexOf('\0');
        if (separator > 0 && separator + 1 < text.length) {
          tags.push({ label: text.slice(0, separator), value: text.slice(separator + 1) });
        } else if (text !== '') {
          tags.push({ label: type, value: text });
        }
      }
      at = dataAt + length + 4;
    }
    return { kind: 'png', tags, removable, hasLocation: tags.some((tag) => /gps|location/i.test(tag.label)) };
  }

  return null;
}

/** JPEG: drops APP1/APP13/APP14 and comment segments, keeping JFIF and the ICC profile. */
function stripJpeg(bytes: Uint8Array, keepIcc: boolean): Uint8Array {
  const segments = jpegSegments(bytes);
  const keep: Uint8Array[] = [];
  const drop = new Set<number>();
  for (const segment of segments) {
    const isMetadata =
      segment.marker === 0xe1 || segment.marker === 0xed || segment.marker === 0xee || segment.marker === 0xfe ||
      (segment.marker === 0xe2 && !keepIcc);
    if (isMetadata) drop.add(segment.start);
  }
  let cursor = 2;
  for (const segment of segments) {
    if (!drop.has(segment.start)) keep.push(bytes.subarray(cursor, segment.start + segment.length));
    cursor = segment.start + segment.length;
    if (segment.marker === 0xda) break;
  }
  // The scan follows the last header segment and must be copied verbatim or the image breaks.
  keep.push(bytes.subarray(cursor));
  const total = 2 + keep.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  out[0] = 0xff;
  out[1] = 0xd8;
  let at = 2;
  for (const part of keep) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** PNG: rebuilds the file without its text and colour-profile chunks, recomputing nothing else. */
function stripPng(bytes: Uint8Array, keepIcc: boolean): Uint8Array {
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length = ((bytes[at] ?? 0) << 24) | ((bytes[at + 1] ?? 0) << 16) | ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
    const type = ascii(bytes, at + 4, 4);
    const end = at + 12 + length;
    const drop = PNG_TEXT_CHUNKS.has(type) || (type === 'iCCP' && !keepIcc);
    if (!drop) parts.push(bytes.subarray(at, Math.min(end, bytes.length)));
    at = end;
  }
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let write = 0;
  for (const part of parts) {
    out.set(part, write);
    write += part.length;
  }
  return out;
}

export type StripResult = { ok: true; bytes: Uint8Array; removed: number } | { ok: false; message: string };

export function stripMetadata(bytes: Uint8Array, options: { keepIcc: boolean } = { keepIcc: true }): StripResult {
  const report = readMetadata(bytes);
  if (!report) return { ok: false, message: 'That file is not a JPEG or PNG, so there is nothing this tool can strip.' };
  const stripped = report.kind === 'jpeg' ? stripJpeg(bytes, options.keepIcc) : stripPng(bytes, options.keepIcc);
  return { ok: true, bytes: stripped, removed: report.removable.length };
}
