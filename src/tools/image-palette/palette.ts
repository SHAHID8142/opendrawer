// SPDX-License-Identifier: AGPL-3.0-or-later
// Pure palette maths for image-palette: bucket the pixels, merge near-neighbours, and report the
// share of the picture each colour covers. No canvas here, so the tests run in Node.

export type Swatch = {
  hex: string;
  r: number;
  g: number;
  b: number;
  /** Share of the sampled pixels, 0–1. */
  share: number;
  /** Contrast against white and black, so the UI can say which label colour will read. */
  onWhite: number;
  onBlack: number;
  textHex: string;
};

export const MAX_COLOURS = 12;

export function hexOf(r: number, g: number, b: number): string {
  const part = (value: number) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** WCAG 2.x relative luminance. */
export function luminance(r: number, g: number, b: number): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: number, b: number): number {
  const high = Math.max(a, b);
  const low = Math.min(a, b);
  return (high + 0.05) / (low + 0.05);
}

/** Colours are reduced to 5 bits per channel before counting, so a photo does not produce 200 000 buckets. */
function bucketOf(r: number, g: number, b: number): number {
  return ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
}

type Accumulator = { count: number; r: number; g: number; b: number };

/** Samples RGBA pixels and returns up to `count` colours, most common first. */
export function extractPalette(pixels: Uint8ClampedArray, count = 8): Swatch[] {
  const buckets = new Map<number, Accumulator>();
  let total = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3] ?? 0;
    // Transparent pixels say nothing about the palette, so they are skipped rather than counted as black.
    if (alpha < 16) continue;
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    const key = bucketOf(r, g, b);
    const entry = buckets.get(key);
    if (entry) {
      entry.count += 1;
      entry.r += r;
      entry.g += g;
      entry.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
    total += 1;
  }
  if (total === 0) return [];

  const sorted = [...buckets.values()].sort((a, b) => b.count - a.count);
  const wanted = Math.max(1, Math.min(MAX_COLOURS, Math.round(count)));

  // Merging near-identical neighbours keeps a smooth gradient from filling every slot with the
  // same blue. The threshold is in 0–255 RGB distance, roughly "cannot be told apart at a glance".
  const merged: Accumulator[] = [];
  for (const entry of sorted) {
    const r = entry.r / entry.count;
    const g = entry.g / entry.count;
    const b = entry.b / entry.count;
    const kept = merged.some((other) => {
      const or = other.r / other.count;
      const og = other.g / other.count;
      const ob = other.b / other.count;
      return Math.hypot(r - or, g - og, b - ob) < 24;
    });
    if (!kept) merged.push(entry);
    if (merged.length >= wanted) break;
  }

  const keptTotal = merged.reduce((sum, entry) => sum + entry.count, 0);
  return merged.map((entry) => {
    const r = entry.r / entry.count;
    const g = entry.g / entry.count;
    const b = entry.b / entry.count;
    const onWhite = contrast(luminance(r, g, b), 1);
    const onBlack = contrast(luminance(r, g, b), 0);
    return {
      hex: hexOf(r, g, b),
      r: Math.round(r),
      g: Math.round(g),
      b: Math.round(b),
      share: entry.count / keptTotal,
      onWhite,
      onBlack,
      // Whoever prints the hex on the swatch needs the readable one.
      textHex: onBlack >= onWhite ? '#000000' : '#ffffff',
    };
  });
}

/** CSS custom properties, which is the form most people paste into a stylesheet. */
export function paletteCss(swatches: Swatch[]): string {
  const lines = swatches.map((swatch, i) => `  --swatch-${i + 1}: ${swatch.hex};`);
  return `:root {\n${lines.join('\n')}\n}\n`;
}

export function paletteJson(swatches: Swatch[], source: string): string {
  return `${JSON.stringify(
    {
      source,
      colours: swatches.map((swatch) => ({
        hex: swatch.hex,
        rgb: [swatch.r, swatch.g, swatch.b],
        share: Math.round(swatch.share * 1000) / 10,
      })),
    },
    null,
    2,
  )}\n`;
}

export function paletteText(swatches: Swatch[]): string {
  return swatches.map((swatch) => swatch.hex).join(', ');
}
