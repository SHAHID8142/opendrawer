// SPDX-License-Identifier: AGPL-3.0-or-later
// Position arithmetic for the image watermark. Pure, so the nine anchors and the tile grid are
// tested without a canvas, and the painter only has to follow these numbers.

export type Anchor = 'top-left' | 'top-center' | 'top-right' | 'middle-left' | 'center' | 'middle-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';

export const ANCHORS: Anchor[] = [
  'top-left', 'top-center', 'top-right',
  'middle-left', 'center', 'middle-right',
  'bottom-left', 'bottom-center', 'bottom-right',
];

export interface WatermarkSettings {
  text: string;
  /** 0.05–1: how strongly the mark shows over the picture. */
  opacity: number;
  /** Share of the image width the text should span, 0.1–1. */
  scale: number;
  anchor: Anchor;
  tiled: boolean;
  /** Margin as a share of the shorter side, so it looks the same on wide and tall pictures. */
  margin: number;
}

export type WatermarkError = { ok: false; message: string };

export function validateWatermark(settings: WatermarkSettings): WatermarkError | null {
  if (settings.text.trim() === '') return { ok: false, message: 'Type the text you want on the picture.' };
  if (!Number.isFinite(settings.opacity) || settings.opacity <= 0 || settings.opacity > 1) {
    return { ok: false, message: 'Opacity must be above 0 and at most 100%.' };
  }
  if (!Number.isFinite(settings.scale) || settings.scale < 0.1 || settings.scale > 1) {
    return { ok: false, message: 'The text size must be between 10% and 100% of the picture width.' };
  }
  return null;
}

export interface Box {
  x: number;
  y: number;
}

function marginOf(width: number, height: number, margin: number): number {
  return Math.round(Math.min(width, height) * Math.min(0.2, Math.max(0, margin)));
}

/** Top-left corner for the mark, given its measured size. */
export function anchorPosition(anchor: Anchor, canvas: { width: number; height: number }, box: { width: number; height: number }, margin: number): Box {
  const pad = marginOf(canvas.width, canvas.height, margin);
  const vertical = anchor.startsWith('top') ? pad : anchor.startsWith('bottom') ? canvas.height - box.height - pad : (canvas.height - box.height) / 2;
  const horizontal = anchor.endsWith('left') ? pad : anchor.endsWith('right') ? canvas.width - box.width - pad : (canvas.width - box.width) / 2;
  return { x: Math.round(horizontal), y: Math.round(vertical) };
}

/** A grid of marks, spaced so neighbours never touch, rotated in the painter. */
export function tilePositions(canvas: { width: number; height: number }, box: { width: number; height: number }): Box[] {
  const gapX = Math.max(24, box.width * 0.6);
  const gapY = Math.max(20, box.height * 1.2);
  const stepX = box.width + gapX;
  const stepY = box.height + gapY;
  const positions: Box[] = [];
  let row = 0;
  for (let y = -box.height; y < canvas.height + box.height; y += stepY, row += 1) {
    // Every other row is shifted by half a step, so a tiled mark does not read as a rigid table.
    const shift = row % 2 === 0 ? 0 : Math.round(stepX / 2);
    for (let x = -box.width + shift; x < canvas.width + box.width; x += stepX) {
      positions.push({ x: Math.round(x), y: Math.round(y) });
    }
  }
  return positions;
}

/** Font size in pixels for the requested share of the image width. */
export function fontSizeFor(width: number, height: number, scale: number): number {
  // The shorter side decides, so a wide picture does not get absurdly large text.
  const base = Math.min(width, height);
  return Math.max(10, Math.round(base * 0.16 * Math.min(1, Math.max(0.1, scale))));
}
