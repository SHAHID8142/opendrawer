// SPDX-License-Identifier: AGPL-3.0-or-later
// A ZIP writer that can deflate. The store-only writer stays in zip.ts (it serves image batches);
// this one is for real documents, where compression is the whole point.

import { crc32, dosTimestamp } from './zip.ts';

export interface WriteEntry {
  name: string;
  bytes: Uint8Array;
  /** Milliseconds since the epoch; defaults to now. */
  modified?: number;
}

export type Compression = 'store' | 'deflate';

/** The browser and Node both spell deflate-raw; anything else means the entry stays stored. */
async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function u16(view: DataView, at: number, value: number): void {
  view.setUint16(at, value, true);
}
function u32(view: DataView, at: number, value: number): void {
  view.setUint32(at, value, true);
}

/**
 * One pass over the entries, then the central directory, then the end record. Sizes are known
 * before anything is written, so no data descriptors are needed and the archive is readable by
 * every unzip tool.
 */
export async function writeZip(entries: WriteEntry[], level: Compression = 'deflate'): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const prepared = await Promise.all(
    entries.map(async (entry) => {
      const name = encoder.encode(entry.name);
      const stored = entry.bytes;
      const crc = crc32(stored);
      const compressed = level === 'deflate' ? await deflate(stored) : stored;
      // Deflating tiny or already-compressed data can grow it; storing is then the better answer.
      const useDeflate = level === 'deflate' && compressed.length < stored.length;
      return {
        name,
        data: useDeflate ? compressed : stored,
        crc,
        size: stored.length,
        method: useDeflate ? 8 : 0,
        stamp: dosTimestamp(entry.modified ? new Date(entry.modified) : new Date()),
      };
    }),
  );

  const localSize = prepared.reduce((sum, entry) => sum + 30 + entry.name.length + entry.data.length, 0);
  const centralSize = prepared.reduce((sum, entry) => sum + 46 + entry.name.length, 0);
  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  let at = 0;
  const offsets: number[] = [];

  for (const entry of prepared) {
    offsets.push(at);
    u32(view, at, 0x04034b50);
    u16(view, at + 4, 20); // version needed
    u16(view, at + 6, 0x0800); // UTF-8 names
    u16(view, at + 8, entry.method);
    u16(view, at + 10, entry.stamp.time);
    u16(view, at + 12, entry.stamp.date);
    u32(view, at + 14, entry.crc);
    u32(view, at + 18, entry.data.length);
    u32(view, at + 22, entry.size);
    u16(view, at + 26, entry.name.length);
    u16(view, at + 28, 0);
    out.set(entry.name, at + 30);
    out.set(entry.data, at + 30 + entry.name.length);
    at += 30 + entry.name.length + entry.data.length;
  }

  const centralStart = at;
  prepared.forEach((entry, index) => {
    u32(view, at, 0x02014b50);
    u16(view, at + 4, 20);
    u16(view, at + 6, 20);
    u16(view, at + 8, 0x0800);
    u16(view, at + 10, entry.method);
    u16(view, at + 12, entry.stamp.time);
    u16(view, at + 14, entry.stamp.date);
    u32(view, at + 16, entry.crc);
    u32(view, at + 20, entry.data.length);
    u32(view, at + 24, entry.size);
    u16(view, at + 28, entry.name.length);
    u16(view, at + 30, 0);
    u16(view, at + 32, 0);
    u16(view, at + 34, 0);
    u16(view, at + 36, 0);
    u32(view, at + 38, 0);
    u32(view, at + 42, offsets[index] ?? 0);
    out.set(entry.name, at + 46);
    at += 46 + entry.name.length;
  });

  u32(view, at, 0x06054b50);
  u16(view, at + 4, 0);
  u16(view, at + 6, 0);
  u16(view, at + 8, prepared.length);
  u16(view, at + 10, prepared.length);
  u32(view, at + 12, at - centralStart);
  u32(view, at + 16, centralStart);
  u16(view, at + 20, 0);
  return out;
}
