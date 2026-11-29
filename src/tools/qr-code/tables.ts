// SPDX-License-Identifier: AGPL-3.0-or-later
// QR constants that are not per-version: the four correction levels and the capacity maths
// that reads the version table in spec.ts.

import { VERSION_SPECS, type VersionSpec } from './spec.ts';

export type EcLevel = 'L' | 'M' | 'Q' | 'H';

export const MAX_VERSION = 40;

/** Format-information code for each level, as ISO/IEC 18004 numbers them. */
export const EC_FORMAT_BITS: Record<EcLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };

export function specFor(version: number): VersionSpec {
  const spec = VERSION_SPECS[version - 1];
  if (!spec) throw new RangeError(`QR version ${version} is outside 1–40`);
  return spec;
}

export function dataCodewords(version: number, level: EcLevel): number {
  const spec = specFor(version);
  const [ecPerBlock, groups] = spec.levels[level];
  const blocks = groups.reduce((total, [count]) => total + count, 0);
  return spec.total - ecPerBlock * blocks;
}

/** Character-count field width in bits, per mode and version range. */
export function countBits(mode: 'numeric' | 'alphanumeric' | 'byte', version: number): number {
  const range = version <= 9 ? 0 : version <= 26 ? 1 : 2;
  if (mode === 'numeric') return [10, 12, 14][range]!;
  if (mode === 'alphanumeric') return [9, 11, 13][range]!;
  return [8, 16, 16][range]!;
}
