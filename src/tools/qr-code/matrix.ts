// SPDX-License-Identifier: AGPL-3.0-or-later
// Lays out a QR matrix: function patterns, data placement, the eight masks and the penalty
// score that picks the best one. Follows ISO/IEC 18004 as implemented by Nayuki's qrcodegen.

import { ALIGNMENT, EC_FORMAT_BITS, type EcLevel } from './tables.ts';

export interface QrMatrix {
  size: number;
  /** Row-major modules; true is dark. */
  modules: boolean[][];
}

const MASKS: ((row: number, col: number) => boolean)[] = [
  (row, col) => (row + col) % 2 === 0,
  (row) => row % 2 === 0,
  (_, col) => col % 3 === 0,
  (row, col) => (row + col) % 3 === 0,
  (row, col) => (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0,
  (row, col) => ((row * col) % 2) + ((row * col) % 3) === 0,
  (row, col) => (((row * col) % 2) + ((row * col) % 3)) % 2 === 0,
  (row, col) => (((row + col) % 2) + ((row * col) % 3)) % 2 === 0,
];

function bit(value: number, index: number): boolean {
  return ((value >>> index) & 1) !== 0;
}

function formatBits(level: EcLevel, mask: number): number {
  const data = (EC_FORMAT_BITS[level] << 3) | mask;
  let remainder = data;
  for (let index = 0; index < 10; index += 1) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
  return ((data << 10) | remainder) ^ 0x5412;
}

function versionBits(version: number): number {
  let remainder = version;
  for (let index = 0; index < 12; index += 1) remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25);
  return (version << 12) | remainder;
}

export function buildMatrix(codewords: number[], version: number, level: EcLevel): QrMatrix {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  const setFunction = (row: number, col: number, dark: boolean): void => {
    modules[row]![col] = dark;
    reserved[row]![col] = true;
  };

  // Finder patterns with their separators, in three corners.
  for (const [top, left] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ]) {
    for (let row = -1; row <= 7; row += 1) {
      for (let col = -1; col <= 7; col += 1) {
        const targetRow = top! + row;
        const targetCol = left! + col;
        if (targetRow < 0 || targetRow >= size || targetCol < 0 || targetCol >= size) continue;
        const inRing = row >= 0 && row <= 6 && col >= 0 && col <= 6 && (row === 0 || row === 6 || col === 0 || col === 6);
        const inCore = row >= 2 && row <= 4 && col >= 2 && col <= 4;
        setFunction(targetRow, targetCol, inRing || inCore);
      }
    }
  }

  // Timing patterns along row 6 and column 6.
  for (let index = 8; index < size - 8; index += 1) {
    const dark = index % 2 === 0;
    if (!reserved[6]![index]) setFunction(6, index, dark);
    if (!reserved[index]![6]) setFunction(index, 6, dark);
  }

  // Alignment patterns, skipping the three that would sit on a finder.
  const centres = ALIGNMENT[version] ?? [];
  for (const row of centres) {
    for (const col of centres) {
      if ((row === 6 && col === 6) || (row === 6 && col === size - 7) || (row === size - 7 && col === 6)) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const dark = Math.max(Math.abs(dy), Math.abs(dx)) !== 1;
          setFunction(row + dy, col + dx, dark);
        }
      }
    }
  }

  // Reserve the format areas now; their bits are written after the mask is chosen.
  const reserveFormat = (): void => {
    for (let index = 0; index <= 8; index += 1) {
      if (!reserved[8]![index]) setFunction(8, index, false);
      if (!reserved[index]![8]) setFunction(index, 8, false);
    }
    for (let index = 0; index < 8; index += 1) {
      setFunction(8, size - 1 - index, false);
      setFunction(size - 1 - index, 8, false);
    }
  };
  reserveFormat();

  // Version information blocks exist from version 7.
  if (version >= 7) {
    const bits = versionBits(version);
    for (let index = 0; index < 18; index += 1) {
      const dark = bit(bits, index);
      const a = size - 11 + (index % 3);
      const b = Math.floor(index / 3);
      setFunction(b, a, dark);
      setFunction(a, b, dark);
    }
  }

  // Data goes in a zigzag from the bottom right, two columns at a time, skipping column 6.
  let cursor = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let offset = 0; offset < 2; offset += 1) {
        const col = right - offset;
        const upward = ((right + 1) & 2) === 0;
        const row = upward ? size - 1 - vert : vert;
        if (reserved[row]![col]) continue;
        if (cursor < codewords.length * 8) {
          const byte = codewords[cursor >>> 3] ?? 0;
          modules[row]![col] = bit(byte, 7 - (cursor & 7));
          cursor += 1;
        }
      }
    }
  }

  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = modules;
  for (let mask = 0; mask < MASKS.length; mask += 1) {
    const candidate = modules.map((row) => [...row]);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (!reserved[row]![col] && MASKS[mask]!(row, col)) candidate[row]![col] = !candidate[row]![col];
      }
    }
    placeFormat(candidate, size, level, mask);
    const penalty = score(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestModules = candidate;
    }
  }

  return { size, modules: bestModules };
}

function placeFormat(modules: boolean[][], size: number, level: EcLevel, mask: number): void {
  const bits = formatBits(level, mask);
  // set(row, col): the first copy runs down column 8 and along row 8, the second sits in
  // the bottom-left and top-right corners (ISO/IEC 18004 §8.9).
  const set = (row: number, col: number, dark: boolean): void => {
    modules[row]![col] = dark;
  };
  for (let index = 0; index <= 5; index += 1) set(index, 8, bit(bits, index));
  set(7, 8, bit(bits, 6));
  set(8, 8, bit(bits, 7));
  set(8, 7, bit(bits, 8));
  for (let index = 9; index < 15; index += 1) set(8, 14 - index, bit(bits, index));

  for (let index = 0; index < 8; index += 1) set(8, size - 1 - index, bit(bits, index));
  for (let index = 8; index < 15; index += 1) set(size - 15 + index, 8, bit(bits, index));
  set(size - 8, 8, true);
}

/** Penalty score from the four ISO rules; lower is more readable. */
export function score(modules: boolean[][], size: number): number {
  let penalty = 0;

  const runs = (getter: (index: number) => boolean[]): void => {
    for (let outer = 0; outer < size; outer += 1) {
      const line = getter(outer);
      let runLength = 1;
      for (let inner = 1; inner < size; inner += 1) {
        if (line[inner] === line[inner - 1]) {
          runLength += 1;
          if (runLength === 5) penalty += 3;
          else if (runLength > 5) penalty += 1;
        } else {
          runLength = 1;
        }
      }
    }
  };
  runs((row) => modules[row]!);
  runs((col) => modules.map((row) => row[col]!));

  for (let row = 0; row < size - 1; row += 1) {
    for (let col = 0; col < size - 1; col += 1) {
      const value = modules[row]![col];
      if (value === modules[row]![col + 1] && value === modules[row + 1]![col] && value === modules[row + 1]![col + 1]) {
        penalty += 3;
      }
    }
  }

  const finderRun = [true, false, true, true, true, false, true];
  const check = (line: boolean[], start: number): boolean => finderRun.every((expected, offset) => line[start + offset] === expected);
  const scoreLine = (line: boolean[]): void => {
    for (let start = 0; start + 7 <= size; start += 1) {
      if (!check(line, start)) continue;
      const before = line.slice(Math.max(0, start - 4), start);
      const after = line.slice(start + 7, start + 11);
      const quietBefore = before.length === 4 && before.every((value) => value === false);
      const quietAfter = after.length === 4 && after.every((value) => value === false);
      if (quietBefore || quietAfter) penalty += 40;
    }
  };
  for (let row = 0; row < size; row += 1) scoreLine(modules[row]!);
  for (let col = 0; col < size; col += 1) scoreLine(modules.map((row) => row[col]!));

  let dark = 0;
  for (const row of modules) for (const value of row) if (value) dark += 1;
  const percent = (dark * 100) / (size * size);
  penalty += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return penalty;
}
