// SPDX-License-Identifier: AGPL-3.0-or-later
// Byte, numeric and alphanumeric QR data: choose the mode, pick the smallest version that
// fits, add error correction and interleave the blocks. Pure arithmetic; the matrix comes
// from matrix.ts.

import { reedSolomon } from './galois.ts';
import { countBits, dataCodewords, MAX_VERSION, specFor, type EcLevel } from './tables.ts';

export type QrMode = 'numeric' | 'alphanumeric' | 'byte';

export type EncodeOutcome =
  | { ok: true; version: number; codewords: number[]; level: EcLevel; mode: QrMode; bytes: number }
  | { ok: false; message: string };

const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const MODE_BITS: Record<QrMode, number> = { numeric: 0b0001, alphanumeric: 0b0010, byte: 0b0100 };
/** ECI designator 26 means UTF-8; scanners that read it stop guessing the encoding. */
const ECI_UTF8 = 0b0111;

class BitBuffer {
  readonly bits: number[] = [];

  push(value: number, length: number): void {
    for (let index = length - 1; index >= 0; index -= 1) this.bits.push((value >>> index) & 1);
  }

  get length(): number {
    return this.bits.length;
  }
}

/** Picks the densest mode that can carry the text exactly. */
export function chooseMode(text: string): QrMode {
  if (/^[0-9]+$/.test(text)) return 'numeric';
  if ([...text].every((char) => ALPHANUMERIC.includes(char))) return 'alphanumeric';
  return 'byte';
}

function payloadBits(text: string, mode: QrMode): number {
  if (mode === 'numeric') {
    const groups = Math.floor(text.length / 3);
    const rest = text.length % 3;
    return groups * 10 + (rest === 2 ? 7 : rest === 1 ? 4 : 0);
  }
  if (mode === 'alphanumeric') {
    return Math.floor(text.length / 2) * 11 + (text.length % 2 === 1 ? 6 : 0);
  }
  return new TextEncoder().encode(text).length * 8;
}

/** Total bits needed, including mode, ECI and count fields. */
function totalBits(text: string, mode: QrMode, version: number, needsEci: boolean): number {
  const header = 4 + (needsEci ? 12 : 0) + (mode === 'byte' ? countBits('byte', version) : countBits(mode, version));
  return header + payloadBits(text, mode);
}

export function chooseVersion(text: string, level: EcLevel, mode: QrMode, needsEci: boolean): number | null {
  for (let version = 1; version <= MAX_VERSION; version += 1) {
    if (totalBits(text, mode, version, needsEci) <= dataCodewords(version, level) * 8) return version;
  }
  return null;
}

function writePayload(buffer: BitBuffer, text: string, mode: QrMode): void {
  if (mode === 'numeric') {
    for (let index = 0; index < text.length; index += 3) {
      const chunk = text.slice(index, index + 3);
      buffer.push(Number(chunk), chunk.length === 3 ? 10 : chunk.length === 2 ? 7 : 4);
    }
    return;
  }
  if (mode === 'alphanumeric') {
    for (let index = 0; index < text.length; index += 2) {
      const first = ALPHANUMERIC.indexOf(text[index]!);
      const second = text[index + 1] === undefined ? -1 : ALPHANUMERIC.indexOf(text[index + 1]!);
      if (second < 0) buffer.push(first, 6);
      else buffer.push(first * 45 + second, 11);
    }
    return;
  }
  for (const byte of new TextEncoder().encode(text)) buffer.push(byte, 8);
}

export function encodeBytes(bytes: Uint8Array, version: number, level: EcLevel): number[] {
  // Legacy entry point used by tests: byte mode over raw bytes.
  const text = new TextDecoder().decode(bytes);
  return encodeSegments(text, version, level, 'byte', false);
}

/** Builds the final codeword sequence for a fixed version: data blocks, then interleaved EC. */
function encodeSegments(text: string, version: number, level: EcLevel, mode: QrMode, needsEci: boolean): number[] {
  const [ecPerBlock, groups] = specFor(version).levels[level];
  const capacity = dataCodewords(version, level);
  const buffer = new BitBuffer();
  if (needsEci) {
    buffer.push(ECI_UTF8, 4);
    buffer.push(26, 8);
  }
  buffer.push(MODE_BITS[mode], 4);
  buffer.push(mode === 'byte' ? new TextEncoder().encode(text).length : text.length, countBits(mode, version));
  writePayload(buffer, text, mode);

  buffer.push(0, Math.min(4, capacity * 8 - buffer.length));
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

  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let cursor = 0;
  for (const [count, dataLength] of groups) {
    for (let block = 0; block < count; block += 1) {
      const chunk = data.slice(cursor, cursor + dataLength);
      cursor += dataLength;
      dataBlocks.push(chunk);
      ecBlocks.push(reedSolomon(chunk, ecPerBlock));
    }
  }

  const interleaved: number[] = [];
  const longest = Math.max(...dataBlocks.map((block) => block.length));
  for (let index = 0; index < longest; index += 1) {
    for (const block of dataBlocks) if (index < block.length) interleaved.push(block[index]!);
  }
  for (let index = 0; index < ecPerBlock; index += 1) {
    for (const block of ecBlocks) if (index < block.length) interleaved.push(block[index]!);
  }
  return interleaved;
}

export function encodeQr(text: string, level: EcLevel): EncodeOutcome {
  if (text === '') return { ok: false, message: 'Type something to encode first.' };
  const mode = chooseMode(text);
  // ASCII byte mode needs no ECI; anything else is declared as UTF-8.
  const needsEci = mode === 'byte' && /[^\x00-\x7f]/.test(text);
  const version = chooseVersion(text, level, mode, needsEci);
  if (version === null) {
    const limit = dataCodewords(MAX_VERSION, level);
    return {
      ok: false,
      message: `That text is too long for a QR code at level ${level}. This encoder holds up to ${limit} data codewords (about ${limit} ASCII characters, versions 1–40). Shorten the text or choose a lighter correction level.`,
    };
  }
  return {
    ok: true,
    version,
    codewords: encodeSegments(text, version, level, mode, needsEci),
    level,
    mode,
    bytes: new TextEncoder().encode(text).length,
  };
}
