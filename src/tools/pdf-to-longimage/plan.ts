// SPDX-License-Identifier: AGPL-3.0-or-later
// Pure maths for pdf-to-longimage: scaling, canvas size and the mobile-safe ceilings.
// Node tests cover the edges; only rendering needs a browser.

export interface PageSize {
  width: number;
  height: number;
}

export interface LongImagePlan {
  canvasWidth: number;
  canvasHeight: number;
  /** Scale applied to every page: targetWidth divided by the widest page. */
  scale: number;
}

export type PlanErrorCode = 'NO_PAGES' | 'TOO_TALL' | 'INVALID_WIDTH';

export const MIN_WIDTH_PX = 300;
export const MAX_WIDTH_PX = 1600;
export const MAX_PAGES = 50;
/** Browsers cap canvas height well below the area limit; 20000 px stays safe on phones. */
export const MAX_CANVAS_HEIGHT = 20_000;
export type PlanResult =
  | { ok: true; plan: LongImagePlan }
  | { ok: false; code: PlanErrorCode; message: string };

/**
 * Plans the tall canvas: every page scales to the target width, heights stack. A mixed
 * document scales on the widest page so nothing is cropped.
 */
export function planLongImage(sizes: PageSize[], targetWidth: number): PlanResult {
  if (sizes.length === 0) {
    return {
      ok: false,
      code: 'NO_PAGES',
      message: 'This PDF has no pages to stack.',
    };
  }
  if (!Number.isFinite(targetWidth) || targetWidth < MIN_WIDTH_PX || targetWidth > MAX_WIDTH_PX) {
    return {
      ok: false,
      code: 'INVALID_WIDTH',
      message: `Choose a width between ${MIN_WIDTH_PX} and ${MAX_WIDTH_PX} pixels.`,
    };
  }
  const widest = Math.max(...sizes.map((size) => size.width));
  const scale = targetWidth / widest;
  const canvasWidth = Math.round(widest * scale);
  const canvasHeight = Math.ceil(sizes.reduce((sum, size) => sum + size.height * scale, 0));
  if (canvasHeight > MAX_CANVAS_HEIGHT) {
    return {
      ok: false,
      code: 'TOO_TALL',
      message: `All ${sizes.length} pages stack to ${canvasHeight.toLocaleString('en-GB')} px, above the ${MAX_CANVAS_HEIGHT.toLocaleString('en-GB')} px canvas limit. Use fewer pages or a lower width.`,
    };
  }
  return { ok: true, plan: { canvasWidth, canvasHeight, scale } };
}
