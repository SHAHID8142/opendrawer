// SPDX-License-Identifier: AGPL-3.0-or-later
// Byte-mode QR data: pick the smallest version that fits, encode the bytes, add error
// correction and interleave the blocks. Pure arithmetic; the matrix comes from matrix.ts.

import { reedSolomon } from './galois.ts';
import { BLOCKS, countBits, dataCodewords, MAX_VERSION, type EcLevel } from './tables.ts';

export type EncodeOutcome =
  | { ok: true; version: number; codewords: number[]; level: EcLevel }
  | { ok: false; message: string };

class BitBuffer {
  readonly bits: number[] = [];

  push(value: number, length: number): void {
    for (let index = length - 1; index >= 0; index -= 1) this.bits.push((value >>> index) & 1);
  }

  get length(): number {
    return this.bits.length;
  }
}

export function chooseVersion(byteLength: number, level: EcLevel): number | null {
  for (let version = 1; version <= MAX_VERSION; version += 1) {
    const capacity = dataCodewords(version, level) * 8;
    if (4 + countBits(version) + byteLength * 8 <= capacity) return version;
  }
  return null;
}

/** Builds the final codeword sequence: data blocks followed by interleaved EC blocks. */
export function encodeBytes(bytes: Uint8Array, version: number, level: EcLevel): number[] {
  const capacity = dataCodewords(version, level);
  const buffer = new BitBuffer();
  buffer.push(0b0100, 4);
  buffer.push(bytes.length, countBits(version));
  for (const byte of bytes) buffer.push(byte, 8);

  const terminator = Math.min(4, capacity * 8 - buffer.length);
  buffer.push(0, terminator);
  while (buffer.length % 8 !== 0) buffer.bits.push(0);

  const data: number[] = [];
  for (let index = 0; index < buffer.length; index += 8) {
    let byte = 0;
    for (let offset = 0; offset < 8; offset += 1) byte = (byte << 1) | (buffer.bits[index + offset] ?? 0);
    data.push(byte);
  }
  const pads = [0xec, 0x11];
  let padIndex = 0;
  while (data.length < capacity) {
    data.push(pads[padIndex % 2] ?? 0xec);
    padIndex += 1;
  }

  const rows = BLOCKS[`${version}${level}`] ?? [];
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let cursor = 0;
  for (const [count, total, dataLength] of rows) {
    for (let block = 0; block < count; block += 1) {
      const chunk = data.slice(cursor, cursor + dataLength);
      cursor += dataLength;
      dataBlocks.push(chunk);
      ecBlocks.push(reedSolomon(chunk, total - dataLength));
    }
  }

  const interleaved: number[] = [];
  const longest = Math.max(...dataBlocks.map((block) => block.length));
  for (let index = 0; index < longest; index += 1) {
    for (const block of dataBlocks) if (index < block.length) interleaved.push(block[index]!);
  }
  const ecLongest = Math.max(0, ...ecBlocks.map((block) => block.length));
  for (let index = 0; index < ecLongest; index += 1) {
    for (const block of ecBlocks) if (index < block.length) interleaved.push(block[index]!);
  }
  return interleaved;
}

export function encodeQr(text: string, level: EcLevel): EncodeOutcome {
  if (text === '') return { ok: false, message: 'Type something to encode first.' };
  // TextEncoder is UTF-8, which is what phones and scanners expect in byte mode.
  const bytes = new TextEncoder().encode(text);
  const version = chooseVersion(bytes.length, level);
  if (version === null) {
    const limit = dataCodewords(MAX_VERSION, level) - 2;
    return {
      ok: false,
      message: `That text is ${bytes.length} bytes in UTF-8. At level ${level} this encoder holds about ${limit} bytes. Shorten the text or choose a lighter correction level.`,
    };
  }
  return { ok: true, version, codewords: encodeBytes(bytes, version, level), level };
}
