// SPDX-License-Identifier: AGPL-3.0-or-later
// Resize maths and output naming. Pure so node --test can cover the edges.

export type ResizeFormat = 'png' | 'jpeg' | 'webp';

export type ResizeMode =
  | { kind: 'percent'; percent: number }
  | { kind: 'fit'; maxWidth: number; maxHeight: number };

export interface TargetSize {
  width: number;
  height: number;
}

/**
 * Percent keeps the aspect and rounds to whole pixels; fit scales down inside the box and
 * never enlarges, because upscaling softens pixels without adding detail.
 */
export function computeTargetSize(
  width: number,
  height: number,
  mode: ResizeMode,
): { ok: true; size: TargetSize } | { ok: false; message: string } {
  if (width < 1 || height < 1) {
    return { ok: false, message: 'The image has no pixels to resize.' };
  }
  if (mode.kind === 'percent') {
    if (mode.percent < 1 || mode.percent > 500) {
      return { ok: false, message: 'The percentage must be between 1 and 500.' };
    }
    const scaled = (side: number) => Math.max(1, Math.round((side * mode.percent) / 100));
    return { ok: true, size: { width: scaled(width), height: scaled(height) } };
  }
  if (mode.maxWidth < 1 || mode.maxHeight < 1) {
    return { ok: false, message: 'Enter a width and height of at least 1 pixel.' };
  }
  const scale = Math.min(mode.maxWidth / width, mode.maxHeight / height, 1);
  const fit = (side: number) => Math.max(1, Math.round(side * scale));
  return { ok: true, size: { width: fit(width), height: fit(height) } };
}

export function resizeMime(format: ResizeFormat): 'image/png' | 'image/jpeg' | 'image/webp' {
  if (format === 'jpeg') return 'image/jpeg';
  if (format === 'webp') return 'image/webp';
  return 'image/png';
}

export function resizeFileName(imageName: string, format: ResizeFormat): string {
  const base = imageName
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^\w.\- ]+/g, '_')
    .slice(0, 60)
    .trim();
  const safe = base === '' || base === '.' ? 'image' : base;
  return `${safe}-resized.${format === 'jpeg' ? 'jpg' : format}`;
}

export function describeResize(mode: ResizeMode): string {
  if (mode.kind === 'percent') {
    return mode.percent === 100 ? 'Same size' : `Scaled to ${mode.percent}%`;
  }
  return `Fitted within ${mode.maxWidth} × ${mode.maxHeight} px (never enlarged)`;
}

/** Adds -2, -3… before the extension so a batch ZIP never contains duplicate names. */
export function uniqueResizeName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let index = 2;
  let candidate = `${base}-${index}${extension}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${base}-${index}${extension}`;
  }
  used.add(candidate);
  return candidate;
}
