// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared text-line stamping: geometry, the Latin-only rule, and the pdf-lib draw call.
// add-text, date-stamp and stamp-pdf reuse this so placement and limits cannot drift apart.

import { grayscale, PDFDocument, StandardFonts } from 'pdf-lib';

/** 1 mm in PDF points; PDF pages are measured in 1/72 inch. */
export const STAMP_MM_TO_PT = 72 / 25.4;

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

export const MIN_STAMP_SIZE_PT = 6;
export const MAX_STAMP_SIZE_PT = 96;
export const MAX_STAMP_MARGIN_MM = 30;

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

/**
 * Helvetica is a WinAnsi font: characters outside Latin-1 printable range cannot be
 * encoded. Returns up to three offending characters so an error can name them.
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

export interface StampRequest {
  /** A loaded document; the caller owns validation of pages and options. */
  pdf: PDFDocument;
  text: string;
  sizePt: number;
  marginPt: number;
  pages: number[];
  placement: TextPlacement;
}

/** Draws the trimmed line once per page. Returns how many pages could not fit it. */
export async function stampText(request: StampRequest): Promise<number> {
  const font = await request.pdf.embedFont(StandardFonts.Helvetica);
  const text = request.text.trim();
  let overflowPages = 0;
  for (const pageNumber of request.pages) {
    const page = request.pdf.getPage(pageNumber - 1);
    const box = page.getCropBox();
    const textWidth = font.widthOfTextAtSize(text, request.sizePt);
    const spot = placeText(box, textWidth, request.sizePt, request.marginPt, request.placement);
    if (spot.overflows) overflowPages += 1;
    page.drawText(text, {
      x: spot.x,
      y: spot.y,
      size: request.sizePt,
      font,
      color: grayscale(0),
    });
  }
  return overflowPages;
}
