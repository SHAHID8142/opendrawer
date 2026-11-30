// SPDX-License-Identifier: AGPL-3.0-or-later
// The archive side of the zip tool: safe names, a size and count budget, and extraction that
// inflates one entry at a time so a zip bomb cannot take the tab down.

import { crc32 } from '../../lib/zip.ts';

export const MAX_ENTRIES = 500;
export const MAX_TOTAL_BYTES = 200 * 1024 * 1024;
export const MAX_ENTRY_BYTES = 100 * 1024 * 1024;

export interface ArchiveItem {
  /** Name as stored in the archive, for display. */
  rawName: string;
  /** Name we would write if it were saved: no directories, no traversal, no control characters. */
  name: string;
  size: number;
  compressedSize: number;
  method: number;
  index: number;
}

export type InspectResult = { ok: true; items: ArchiveItem[]; totalBytes: number } | { ok: false; message: string };

const utf8 = new TextDecoder();

/**
 * Archives are hostile until proven otherwise. `../../etc/passwd`, absolute paths, Windows drives
 * and control characters are all reduced to a plain file name, and duplicates get a suffix.
 */
export function safeName(raw: string, used: Set<string> = new Set()): string {
  const withoutDirs = raw.replace(/\\/g, '/').split('/').filter((part) => part !== '' && part !== '.' && part !== '..').pop() ?? '';
  const cleaned = withoutDirs
    // Control characters and the characters Windows cannot store.
    .replace(/[\u0000-\u001f<>:"|?*]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  const base = cleaned === '' ? 'entry' : cleaned.slice(0, 120);
  let candidate = base;
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    const dot = base.lastIndexOf('.');
    candidate = dot > 0 ? `${base.slice(0, dot)}-${counter}${base.slice(dot)}` : `${base}-${counter}`;
    counter += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function read16(bytes: Uint8Array, at: number): number {
  return (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8);
}
function read32(bytes: Uint8Array, at: number): number {
  return ((bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8) | ((bytes[at + 2] ?? 0) << 16) | ((bytes[at + 3] ?? 0) << 24)) >>> 0;
}

/** Reads only the central directory: no inflation happens until an entry is asked for. */
export function inspectZip(bytes: Uint8Array): InspectResult {
  let end = -1;
  const floor = Math.max(0, bytes.length - 66_000);
  for (let at = bytes.length - 22; at >= floor; at -= 1) {
    if (read32(bytes, at) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) return { ok: false, message: 'That file is not a ZIP archive.' };

  const count = read16(bytes, end + 10);
  if (count === 0) return { ok: false, message: 'That archive is empty.' };
  if (count > MAX_ENTRIES) {
    return { ok: false, message: `That archive holds ${count} entries. This tool opens up to ${MAX_ENTRIES}.` };
  }

  let offset = read32(bytes, end + 16);
  const items: ArchiveItem[] = [];
  const used = new Set<string>();
  let totalBytes = 0;

  for (let index = 0; index < count; index += 1) {
    if (read32(bytes, offset) !== 0x02014b50) return { ok: false, message: 'The archive directory is damaged.' };
    const method = read16(bytes, offset + 10);
    const compressedSize = read32(bytes, offset + 20);
    const size = read32(bytes, offset + 24);
    const nameLength = read16(bytes, offset + 28);
    const extraLength = read16(bytes, offset + 30);
    const commentLength = read16(bytes, offset + 32);
    const rawName = utf8.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));

    if (method !== 0 && method !== 8) {
      return { ok: false, message: `"${rawName}" uses a compression method this tool does not handle.` };
    }
    // A directory entry has no data of its own; skip it rather than listing an empty file.
    if (rawName.endsWith('/')) {
      offset += 46 + nameLength + extraLength + commentLength;
      continue;
    }

    totalBytes += size;
    if (size > MAX_ENTRY_BYTES) {
      return { ok: false, message: `"${rawName}" unpacks to ${Math.round(size / 1024 / 1024)} MB on its own. The limit is 100 MB per file.` };
    }
    if (totalBytes > MAX_TOTAL_BYTES) {
      return {
        ok: false,
        message: `That archive unpacks to more than ${Math.round(MAX_TOTAL_BYTES / 1024 / 1024)} MB in total, which looks like a zip bomb.`,
      };
    }

    items.push({ rawName, name: safeName(rawName, used), size, compressedSize, method, index: items.length });
    offset += 46 + nameLength + extraLength + commentLength;
  }

  if (items.length === 0) return { ok: false, message: 'That archive contains no files.' };
  return { ok: true, items, totalBytes };
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export type ExtractResult = { ok: true; bytes: Uint8Array } | { ok: false; message: string };

/** Inflates one entry and checks its CRC: a corrupted archive is reported, not handed over. */
export async function extractEntry(bytes: Uint8Array, item: ArchiveItem): Promise<ExtractResult> {
  let end = -1;
  for (let at = bytes.length - 22; at >= 0; at -= 1) {
    if (read32(bytes, at) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) return { ok: false, message: 'That file is not a ZIP archive.' };

  const count = read16(bytes, end + 10);
  let offset = read32(bytes, end + 16);
  for (let index = 0; index < count; index += 1) {
    const nameLength = read16(bytes, offset + 28);
    const extraLength = read16(bytes, offset + 30);
    const commentLength = read16(bytes, offset + 32);
    const crc = read32(bytes, offset + 16);
    const compressedSize = read32(bytes, offset + 20);
    const name = utf8.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (name === item.rawName) {
      const localOffset = read32(bytes, offset + 42);
      if (read32(bytes, localOffset) !== 0x04034b50) return { ok: false, message: `"${name}" is damaged.` };
      const localNameLength = read16(bytes, localOffset + 26);
      const localExtra = read16(bytes, localOffset + 28);
      const start = localOffset + 30 + localNameLength + localExtra;
      const raw = bytes.subarray(start, start + compressedSize);
      try {
        const data = item.method === 0 ? raw.slice() : await inflateRaw(raw);
        if (crc32(data) !== crc) return { ok: false, message: `"${name}" failed its checksum, so the file is corrupt.` };
        return { ok: true, bytes: data };
      } catch {
        return { ok: false, message: `"${name}" could not be decompressed.` };
      }
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return { ok: false, message: 'That entry is no longer in the archive.' };
}
