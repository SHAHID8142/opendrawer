// SPDX-License-Identifier: AGPL-3.0-or-later
// Pure geometry for add-text: corner/centre placement of a text line inside the crop box.
// PDF points, origin bottom-left, before the page's own rotation is applied.

export type TextPlacement = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right' | 'centre';

export interface TextBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextSpot {
  x: number;
  y: number;
  /** True when the line is wider than the page allows at this size. */
  overflows: boolean;
}

export function placeText(
  box: TextBox,
  textWidth: number,
  sizePt: number,
  marginPt: number,
  placement: TextPlacement,
): TextSpot {
  const availableWidth = Math.max(1, box.width - marginPt * 2);
  const overflows = textWidth > availableWidth;
  const drawWidth = Math.min(textWidth, availableWidth);

  let x: number;
  let y: number;
  switch (placement) {
    case 'bottom-left':
      x = box.x + marginPt;
      y = box.y + marginPt;
      break;
    case 'bottom-right':
      x = box.x + box.width - marginPt - drawWidth;
      y = box.y + marginPt;
      break;
    case 'top-left':
      x = box.x + marginPt;
      y = box.y + box.height - marginPt - sizePt;
      break;
    case 'top-right':
      x = box.x + box.width - marginPt - drawWidth;
      y = box.y + box.height - marginPt - sizePt;
      break;
    case 'centre':
      x = box.x + (box.width - textWidth) / 2;
      y = box.y + (box.height - sizePt) / 2;
      break;
  }
  return { x, y, overflows };
}

export const MIN_TEXT_LENGTH = 1;
export const MAX_TEXT_LENGTH = 200;
export const MIN_SIZE_PT = 6;
export const MAX_SIZE_PT = 96;
export const MAX_MARGIN_MM = 30;

/**
 * Helvetica is a WinAnsi font: characters outside Latin-1 printable range cannot be
 * encoded. Returns up to three offending characters so the error can name them.
 */
export function nonLatinSample(text: string): string[] {
  const offenders: string[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const printableLatin = (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
    if (!printableLatin && !offenders.includes(char)) offenders.push(char);
    if (offenders.length === 3) break;
  }
  return offenders;
}
