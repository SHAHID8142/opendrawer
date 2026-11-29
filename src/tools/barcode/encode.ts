// SPDX-License-Identifier: AGPL-3.0-or-later
// 1D barcode encoders: Code 128, Code 39, EAN-13, EAN-8, UPC-A, ITF-14 and Codabar.
// Each returns the bars in module units plus the human-readable text. Pure, and every
// format is decoded back in the tests with a real reader.

import { CODE128_PATTERNS, CODE39_ALPHABET, CODE39_ASTERISK, CODE39_ENCODINGS, CODABAR_ALPHABET, CODABAR_PATTERNS } from './spec.ts';

export type BarcodeFormat = 'code128' | 'code39' | 'ean13' | 'ean8' | 'upca' | 'itf14' | 'codabar';

export interface Bar {
  /** Start position in modules from the left edge of the barcode. */
  x: number;
  /** Width in modules. */
  width: number;
}

export interface Barcode {
  format: BarcodeFormat;
  /** Bar positions, in module units. */
  bars: Bar[];
  /** Total width in modules. */
  modules: number;
  /** Text a human reads under the bars. */
  text: string;
  /** True when the value had to be padded or a check digit was added. */
  note?: string;
}

export type BarcodeOutcome = { ok: true; barcode: Barcode } | { ok: false; message: string };

const WIDE = 3;
const NARROW = 1;

function fromWidths(widths: number[]): { bars: Bar[]; modules: number } {
  const bars: Bar[] = [];
  let x = 0;
  widths.forEach((width, index) => {
    if (index % 2 === 0) bars.push({ x, width });
    x += width;
  });
  return { bars, modules: x };
}

/** Modulo-10 check digit for EAN/UPC/ITF: weights alternate 3 and 1 from the right. */
export function mod10CheckDigit(digits: string): number {
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    const digit = Number(digits[digits.length - 1 - index]);
    sum += index % 2 === 0 ? digit * 3 : digit;
  }
  return (10 - (sum % 10)) % 10;
}

/** Code 39 check character: the sum of alphabet indexes modulo 43. */
export function code39CheckDigit(text: string): string {
  const sum = [...text].reduce((total, char) => total + CODE39_ALPHABET.indexOf(char), 0);
  return CODE39_ALPHABET[sum % 43] ?? '';
}

// ---------------------------------------------------------------- Code 128

const CODE128_C = 99;
const CODE128_B = 100;

function code128Values(text: string): number[] {
  const values: number[] = [];
  const isDigit = (char: string): boolean => char >= '0' && char <= '9';
  const startsWithPairs = text.length >= 2 && isDigit(text[0] ?? '') && isDigit(text[1] ?? '') && text.length % 2 === 0;
  let index = 0;
  if (startsWithPairs) values.push(105);
  else values.push(104);

  let inC = startsWithPairs;
  while (index < text.length) {
    if (inC) {
      const pair = text.slice(index, index + 2);
      if (pair.length === 2 && /^\d{2}$/.test(pair)) {
        values.push(Number(pair));
        index += 2;
        continue;
      }
      values.push(CODE128_B);
      inC = false;
      continue;
    }
    // A run of six or more digits (even) is shorter in code set C.
    const run = /^\d{6,}/.exec(text.slice(index));
    const even = run ? run[0].length - (run[0].length % 2) : 0;
    if (even >= 6) {
      values.push(CODE128_C);
      inC = true;
      continue;
    }
    values.push(text.charCodeAt(index) - 32);
    index += 1;
  }
  return values;
}

export function encodeCode128(text: string): BarcodeOutcome {
  if (text === '') return { ok: false, message: 'Type something to encode.' };
  if (/[^\x20-\x7e]/.test(text)) {
    return { ok: false, message: 'Code 128 here carries printable ASCII only. Use the QR tool for accents, emoji or other scripts.' };
  }
  const values = code128Values(text);
  const checksum = values.reduce((total, value, index) => total + value * (index === 0 ? 1 : index), 0) % 103;
  const all = [...values, checksum, 106];
  const widths = all.flatMap((value) => CODE128_PATTERNS[value] ?? []);
  const { bars, modules } = fromWidths(widths);
  return { ok: true, barcode: { format: 'code128', bars, modules, text } };
}

// ---------------------------------------------------------------- Code 39

export function encodeCode39(text: string, withChecksum = false): BarcodeOutcome {
  const upper = text.toUpperCase();
  if (upper === '') return { ok: false, message: 'Type something to encode.' };
  const invalid = [...upper].find((char) => !CODE39_ALPHABET.includes(char));
  if (invalid) {
    return { ok: false, message: `Code 39 cannot encode “${invalid}”. Allowed: numbers, A–Z, space and - . $ / + %.` };
  }
  const payload = withChecksum ? upper + code39CheckDigit(upper) : upper;
  const widths: number[] = [];
  const push = (char: string): void => {
    const pattern = char === '*' ? CODE39_ASTERISK : CODE39_ENCODINGS[CODE39_ALPHABET.indexOf(char)] ?? 0;
    for (let bit = 8; bit >= 0; bit -= 1) widths.push((pattern >> bit) & 1 ? WIDE : NARROW);
  };
  push('*');
  for (const char of payload) {
    widths.push(NARROW); // inter-character gap
    push(char);
  }
  widths.push(NARROW);
  push('*');
  const { bars, modules } = fromWidths(widths);
  return { ok: true, barcode: { format: 'code39', bars, modules, text: payload, note: withChecksum ? 'A check character was added.' : undefined } };
}

// ---------------------------------------------------------------- EAN / UPC

const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_R = EAN_L.map((pattern) => [...pattern].map((bit) => (bit === '1' ? '0' : '1')).join(''));
const EAN_G = EAN_R.map((pattern) => [...pattern].reverse().join(''));
const EAN13_PARITY = ['000000', '001011', '001101', '001110', '010011', '011001', '011100', '010101', '010110', '011010'];

function modulesToBars(pattern: string, offset: number): { bars: Bar[]; end: number } {
  const bars: Bar[] = [];
  let x = offset;
  let runStart = -1;
  for (let index = 0; index < pattern.length; index += 1) {
    if (pattern[index] === '1' && runStart < 0) runStart = index;
    if ((pattern[index] === '0' || index === pattern.length - 1) && runStart >= 0) {
      const end = pattern[index] === '1' ? index + 1 : index;
      bars.push({ x: offset + runStart, width: end - runStart });
      runStart = -1;
    }
  }
  x += pattern.length;
  return { bars, end: x };
}

/** EAN-13 from 12 digits (the check digit is added) or a full 13-digit value. */
export function encodeEan13(input: string): BarcodeOutcome {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12) {
    const full = digits + mod10CheckDigit(digits);
    return ean13FromFull(full, 'The check digit was calculated.');
  }
  if (digits.length === 13) return ean13FromFull(digits);
  return { ok: false, message: 'EAN-13 needs 12 digits (the check digit is added) or 13 digits.' };
}

function ean13FromFull(digits: string, note?: string): BarcodeOutcome {
  if (digits.length !== 13) return { ok: false, message: 'EAN-13 needs exactly 13 digits.' };
  if (mod10CheckDigit(digits.slice(0, 12)) !== Number(digits[12])) {
    return { ok: false, message: `The last digit is a check digit: for these 12 digits it should be ${mod10CheckDigit(digits.slice(0, 12))}.` };
  }
  const parity = EAN13_PARITY[Number(digits[0])] ?? '000000';
  let pattern = '101';
  for (let index = 0; index < 6; index += 1) {
    const digit = Number(digits[index + 1]);
    pattern += parity[index] === '1' ? EAN_G[digit] : EAN_L[digit];
  }
  pattern += '01010';
  for (let index = 0; index < 6; index += 1) pattern += EAN_R[Number(digits[index + 7])];
  pattern += '101';
  const { bars, end } = modulesToBars(pattern, 0);
  return { ok: true, barcode: { format: 'ean13', bars, modules: end, text: digits, note } };
}

export function encodeEan8(input: string): BarcodeOutcome {
  const digits = input.replace(/\D/g, '');
  const full = digits.length === 7 ? digits + mod10CheckDigit(digits) : digits;
  if (full.length !== 8) return { ok: false, message: 'EAN-8 needs 7 digits (the check digit is added) or 8 digits.' };
  if (mod10CheckDigit(full.slice(0, 7)) !== Number(full[7])) {
    return { ok: false, message: `The last digit is a check digit: for these 7 digits it should be ${mod10CheckDigit(full.slice(0, 7))}.` };
  }
  let pattern = '101';
  for (let index = 0; index < 4; index += 1) pattern += EAN_L[Number(full[index])];
  pattern += '01010';
  for (let index = 0; index < 4; index += 1) pattern += EAN_R[Number(full[index + 4])];
  pattern += '101';
  const { bars, end } = modulesToBars(pattern, 0);
  return { ok: true, barcode: { format: 'ean8', bars, modules: end, text: full, note: digits.length === 7 ? 'The check digit was calculated.' : undefined } };
}

export function encodeUpcA(input: string): BarcodeOutcome {
  const digits = input.replace(/\D/g, '');
  const twelve = digits.length === 11 ? digits + mod10CheckDigit(digits) : digits;
  if (twelve.length !== 12) return { ok: false, message: 'UPC-A needs 11 digits (the check digit is added) or 12 digits.' };
  if (mod10CheckDigit(twelve.slice(0, 11)) !== Number(twelve[11])) {
    return { ok: false, message: `The last digit is a check digit: for these 11 digits it should be ${mod10CheckDigit(twelve.slice(0, 11))}.` };
  }
  const asEan = encodeEan13(`0${twelve}`);
  if (!asEan.ok) return asEan;
  return { ok: true, barcode: { ...asEan.barcode, format: 'upca', text: twelve, note: digits.length === 11 ? 'The check digit was calculated.' : undefined } };
}

const ITF_DIGITS = ['nnwwn', 'wnnnw', 'nwnnw', 'wwnnn', 'nnwnw', 'wnwnn', 'nwwnn', 'nnnww', 'wnnwn', 'nwnwn'];

/** ITF-14: start 1010, interleaved digit pairs, then the wide-bar stop. */
export function encodeItf14(input: string): BarcodeOutcome {
  const digits = input.replace(/\D/g, '');
  if (digits.length !== 13 && digits.length !== 14) return { ok: false, message: 'ITF-14 needs 13 digits (the check digit is added) or 14 digits.' };
  const full = digits.length === 13 ? digits + mod10CheckDigit(digits) : digits;
  // ITF-14 check digits use the 3-1 weighting across the whole number, as EAN does.
  if (mod10CheckDigit(full.slice(0, 13)) !== Number(full[13])) {
    return { ok: false, message: `The last digit is a check digit: for these 13 digits it should be ${mod10CheckDigit(full.slice(0, 13))}.` };
  }
  const widths: number[] = [NARROW, NARROW, NARROW, NARROW];
  for (let index = 0; index < full.length; index += 2) {
    const bars = ITF_DIGITS[Number(full[index])]!;
    const spaces = ITF_DIGITS[Number(full[index + 1])]!;
    for (let position = 0; position < 5; position += 1) {
      widths.push(bars[position] === 'w' ? WIDE : NARROW);
      widths.push(spaces[position] === 'w' ? WIDE : NARROW);
    }
  }
  widths.push(WIDE, NARROW, NARROW);
  const { bars, modules } = fromWidths(widths);
  return { ok: true, barcode: { format: 'itf14', bars, modules, text: full, note: digits.length === 13 ? 'The check digit was calculated.' : undefined } };
}

/** Codabar: start and stop letters A–D are added when the value lacks them. */
export function encodeCodabar(input: string): BarcodeOutcome {
  const upper = input.toUpperCase();
  if (upper === '') return { ok: false, message: 'Type something to encode.' };
  const body = upper.replace(/^[A-D]/, '').replace(/[A-D]$/, '');
  const invalid = [...body].find((char) => !CODABAR_ALPHABET.includes(char) || 'ABCD'.includes(char));
  if (invalid) {
    return { ok: false, message: `Codabar cannot encode “${invalid}”. Allowed: digits and - $ : / . +.` };
  }
  const value = `A${body}B`;
  const widths: number[] = [];
  [...value].forEach((char, index) => {
    if (index > 0) widths.push(NARROW);
    const pattern = CODABAR_PATTERNS[CODABAR_ALPHABET.indexOf(char)] ?? '';
    for (const element of pattern) widths.push(element === 'w' ? WIDE : NARROW);
  });
  const { bars, modules } = fromWidths(widths);
  return { ok: true, barcode: { format: 'codabar', bars, modules, text: value } };
}

export const FORMATS: { id: BarcodeFormat; label: string; hint: string }[] = [
  { id: 'code128', label: 'Code 128', hint: 'Printable ASCII. The compact default for labels and logistics.' },
  { id: 'code39', label: 'Code 39', hint: 'Numbers and capitals only, plus - . $ / + %. Long bars, but every scanner reads it.' },
  { id: 'ean13', label: 'EAN-13', hint: '12 digits; the check digit is added. The retail barcode on almost every product.' },
  { id: 'ean8', label: 'EAN-8', hint: '7 digits for small packages; the check digit is added.' },
  { id: 'upca', label: 'UPC-A', hint: '11 digits for North American retail; the check digit is added.' },
  { id: 'itf14', label: 'ITF-14', hint: '13 digits for shipping cartons; the check digit is added.' },
  { id: 'codabar', label: 'Codabar', hint: 'Digits and - $ : / . +, used by libraries and blood banks.' },
];

export function encodeBarcode(format: BarcodeFormat, value: string, options: { code39Checksum?: boolean } = {}): BarcodeOutcome {
  switch (format) {
    case 'code128':
      return encodeCode128(value);
    case 'code39':
      return encodeCode39(value, options.code39Checksum ?? false);
    case 'ean13':
      return encodeEan13(value);
    case 'ean8':
      return encodeEan8(value);
    case 'upca':
      return encodeUpcA(value);
    case 'itf14':
      return encodeItf14(value);
    case 'codabar':
      return encodeCodabar(value);
    default:
      return { ok: false, message: 'Choose a format first.' };
  }
}
