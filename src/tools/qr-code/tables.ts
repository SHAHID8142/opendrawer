// SPDX-License-Identifier: AGPL-3.0-or-later
// Static tables from ISO/IEC 18004, limited to versions 1–10 (up to 271 bytes of data at
// the strongest level). Each block row is [block count, total codewords, data codewords].

export type EcLevel = 'L' | 'M' | 'Q' | 'H';

export const MAX_VERSION = 10;

/** Code bits in the format-information field, per level. */
export const EC_FORMAT_BITS: Record<EcLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };

type BlockRow = [number, number, number];

export const BLOCKS: Record<string, BlockRow[]> = {
  '1L': [[1, 26, 19]],
  '1M': [[1, 26, 16]],
  '1Q': [[1, 26, 13]],
  '1H': [[1, 26, 9]],
  '2L': [[1, 44, 34]],
  '2M': [[1, 44, 28]],
  '2Q': [[1, 44, 22]],
  '2H': [[1, 44, 16]],
  '3L': [[1, 70, 55]],
  '3M': [[1, 70, 44]],
  '3Q': [[2, 35, 17]],
  '3H': [[2, 35, 13]],
  '4L': [[1, 100, 80]],
  '4M': [[2, 50, 32]],
  '4Q': [[2, 50, 24]],
  '4H': [[4, 25, 9]],
  '5L': [[1, 134, 108]],
  '5M': [[2, 67, 43]],
  '5Q': [[2, 33, 15], [2, 34, 16]],
  '5H': [[2, 33, 11], [2, 34, 12]],
  '6L': [[2, 86, 68]],
  '6M': [[4, 43, 27]],
  '6Q': [[4, 43, 19]],
  '6H': [[4, 43, 15]],
  '7L': [[2, 98, 78]],
  '7M': [[4, 49, 31]],
  '7Q': [[2, 32, 14], [4, 33, 15]],
  '7H': [[4, 39, 13], [1, 40, 14]],
  '8L': [[2, 121, 97]],
  '8M': [[2, 60, 38], [2, 61, 39]],
  '8Q': [[4, 40, 18], [2, 41, 19]],
  '8H': [[4, 40, 14], [2, 41, 15]],
  '9L': [[2, 146, 116]],
  '9M': [[3, 58, 36], [2, 59, 37]],
  '9Q': [[4, 36, 16], [4, 37, 17]],
  '9H': [[4, 36, 12], [4, 37, 13]],
  '10L': [[2, 86, 68], [2, 87, 69]],
  '10M': [[4, 69, 43], [1, 70, 44]],
  '10Q': [[6, 43, 19], [2, 44, 20]],
  '10H': [[6, 43, 15], [2, 44, 16]],
};

/** Centre coordinates of the alignment patterns, per version (none for version 1). */
export const ALIGNMENT: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

/** Byte-mode character count bits: 8 up to version 9, 16 from version 10. */
export function countBits(version: number): number {
  return version <= 9 ? 8 : 16;
}

export function dataCodewords(version: number, level: EcLevel): number {
  const rows = BLOCKS[`${version}${level}`] ?? [];
  return rows.reduce((total, [count, , data]) => total + count * data, 0);
}
