// SPDX-License-Identifier: AGPL-3.0-or-later
// Replacement-text fitting for edit-text: shrink the size until the new line fits the
// original line's width, capped so it never becomes unreadably small. Pure.

export interface FittedText {
  size: number;
  /** True when even the floor size could not fit — the line may overlap its neighbours. */
  stillTooWide: boolean;
}

export const FLOOR_SIZE = 5;

/**
 * Keeps the original size while the replacement fits the original width, then shrinks in
 * whole-point steps down to the floor. Points in, points out.
 */
export function fitReplacement(
  originalWidth: number,
  originalSize: number,
  newText: string,
  measure: (text: string, size: number) => number,
): FittedText {
  if (measure(newText, originalSize) <= originalWidth) {
    return { size: originalSize, stillTooWide: false };
  }
  let size = Math.floor(originalSize);
  while (size > FLOOR_SIZE) {
    if (measure(newText, size) <= originalWidth) {
      return { size, stillTooWide: false };
    }
    size -= 1;
  }
  return { size: FLOOR_SIZE, stillTooWide: measure(newText, FLOOR_SIZE) > originalWidth };
}
