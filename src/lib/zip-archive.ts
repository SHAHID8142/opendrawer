// SPDX-License-Identifier: AGPL-3.0-or-later
// A small ZIP reader and writer for Office files. Writing stores entries uncompressed (ZIP
// allows it, and text is small); reading handles both stored and deflated entries through
// the platform's own DecompressionStream.

import { zipStoreBytes } from './zip.ts';

export interface ArchiveEntry {
  name: string;
  bytes: Uint8Array;
}

/** ZIP with stored entries, as bytes. */
export function zipBytes(entries: ArchiveEntry[]): Uint8Array {
  return zipStoreBytes(entries);
}

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;

function readU16(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8);
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0
  );
}

function decodeName(bytes: Uint8Array, offset: number, length: number): string {
  return new TextDecoder('utf-8').decode(bytes.subarray(offset, offset + length));
}

/** Finds the end-of-central-directory record, scanning back over the optional comment. */
function findEnd(bytes: Uint8Array): number {
  for (let offset = bytes.length - 22; offset >= 0 && offset > bytes.length - 66_000; offset -= 1) {
    if (readU32(bytes, offset) === EOCD_SIGNATURE) return offset;
  }
  return -1;
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Reads every entry of a ZIP archive. Throws when the file is not a ZIP. */
export async function unzip(bytes: Uint8Array): Promise<ArchiveEntry[]> {
  const end = findEnd(bytes);
  if (end < 0) throw new Error('This file is not a ZIP archive.');
  const count = readU16(bytes, end + 10);
  let offset = readU32(bytes, end + 16);
  const entries: ArchiveEntry[] = [];

  for (let index = 0; index < count; index += 1) {
    if (readU32(bytes, offset) !== CENTRAL_SIGNATURE) throw new Error('The ZIP directory is damaged.');
    const method = readU16(bytes, offset + 10);
    const compressedSize = readU32(bytes, offset + 20);
    const nameLength = readU16(bytes, offset + 28);
    const extraLength = readU16(bytes, offset + 30);
    const commentLength = readU16(bytes, offset + 32);
    const localOffset = readU32(bytes, offset + 42);
    const name = decodeName(bytes, offset + 46, nameLength);

    if (readU32(bytes, localOffset) !== LOCAL_SIGNATURE) throw new Error(`The entry ${name} is damaged.`);
    const localNameLength = readU16(bytes, localOffset + 26);
    const localExtraLength = readU16(bytes, localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const raw = bytes.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) entries.push({ name, bytes: raw });
    else if (method === 8) entries.push({ name, bytes: await inflateRaw(raw) });
    else throw new Error(`The entry ${name} uses an unsupported compression method.`);

    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** Convenience: one entry by name, or null. */
export function entryNamed(entries: ArchiveEntry[], name: string): ArchiveEntry | null {
  return entries.find((entry) => entry.name === name) ?? null;
}

export { zipStoreBytes as zip };
