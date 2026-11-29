// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared body-text guess: the most common font size in a PDF's text layer. Heading
// heuristics in the convert tools all need it, so it lives in one place.

import type { PdfTextLine } from './pdf-text.ts';

/** The most common font size across the lines — treated as body text. */
export function bodySize(lines: PdfTextLine[]): number {
  const counts = new Map<number, number>();
  for (const line of lines) {
    // Half-point buckets: PDF producers often differ by 0.01 pt for the same style.
    const rounded = Math.round(line.size * 2) / 2;
    counts.set(rounded, (counts.get(rounded) ?? 0) + 1);
  }
  // Ties break toward the smaller size: body text is the most common AND the baseline.
  let best = Number.POSITIVE_INFINITY;
  let bestCount = -1;
  for (const [size, count] of counts) {
    if (count > bestCount || (count === bestCount && size < best)) {
      best = size;
      bestCount = count;
    }
  }
  return Number.isFinite(best) ? best : 10;
}
