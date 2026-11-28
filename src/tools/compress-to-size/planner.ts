// SPDX-License-Identifier: AGPL-3.0-or-later
// The attempt ladder for hitting a target size: pure so Node tests can check it without a browser.

export interface Attempt {
  /** Raster DPI for the rebuild; lossless attempts never run through the planner. */
  dpi: number;
  /** JPEG quality for the rebuild, 0-1. */
  quality: number;
  /** Human-readable stage name for progress and results. */
  label: string;
}

export const LOSSLESS_LABEL = 'Lossless rebuild';

// Ordered from best-looking to smallest. Each stage re-renders every page, so the
// ladder is short and stops at the first attempt that fits the target.
export const RASTER_LADDER: Attempt[] = [
  { dpi: 150, quality: 0.92, label: '150 DPI, fine quality' },
  { dpi: 150, quality: 0.75, label: '150 DPI, medium quality' },
  { dpi: 110, quality: 0.6, label: '110 DPI, smaller' },
  { dpi: 72, quality: 0.5, label: '72 DPI, smallest' },
];

/** Total stages the tool may try, including the lossless rebuild. */
export const TOTAL_STAGES = RASTER_LADDER.length + 1;

export function fitsTarget(size: number, targetBytes: number): boolean {
  return size > 0 && size <= targetBytes;
}

/** The smallest candidate seen so far, used when nothing fits. */
export function keepSmaller<T extends { bytes: Uint8Array; label: string }>(
  best: T | null,
  candidate: T,
): T {
  if (best === null || candidate.bytes.length < best.bytes.length) return candidate;
  return best;
}

export function targetLabel(targetBytes: number): string {
  if (targetBytes >= 1_048_576) return `${Math.round(targetBytes / 1_048_576)} MB`;
  return `${Math.max(1, Math.round(targetBytes / 1024))} KB`;
}
