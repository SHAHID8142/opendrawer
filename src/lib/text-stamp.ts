// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared text-line stamping: geometry, the Latin-only rule, the draw call, and the full
// load-validate-draw-save pipeline. add-text, date-stamp and stamp-pdf reuse this so
// placement, guards and limits cannot drift apart.

import type { PDFDocument } from 'pdf-lib';
import { looksLikePdf } from './pdf.ts';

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
  // Loaded on use: pdf-lib is half a megabyte and no page needs it before a file arrives.
  const { StandardFonts, grayscale } = await import('pdf-lib');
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

export type StampLineErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'INVALID_TEXT'
  | 'EMPTY'
  | 'PAGE_OUT_OF_RANGE'
  | 'INVALID_OPTIONS'
  | 'FAILED';

export type StampLineResult =
  | { ok: true; bytes: Uint8Array; placed: number; overflowPages: number }
  | { ok: false; code: StampLineErrorCode; message: string };

export interface StampLineJob {
  name: string;
  bytes: Uint8Array;
  /** The exact line to draw; validate it with validateLine first. */
  text: string;
  maxTextLength: number;
  sizePt: number;
  marginMm: number;
  pages: number[];
  placement: TextPlacement;
}

/** The empty/length/Latin checks every stamping tool shares. */
export function validateLine(text: string, maxTextLength: number): string | null {
  const trimmed = text.trim();
  if (trimmed.length < 1) return 'Type the text to place first.';
  if (trimmed.length > maxTextLength) {
    return `Keep the text under ${maxTextLength} characters.`;
  }
  const offenders = nonLatinSample(trimmed);
  if (offenders.length > 0) {
    return `The built-in font covers Latin letters only. These characters cannot be placed yet: ${offenders.join(' ')}`;
  }
  return null;
}

/**
 * The whole one-line stamp pipeline shared by add-text, date-stamp and stamp-pdf:
 * sniff, load, page bounds, draw, save. The text must already be validated.
 */
export async function stampPdfLine(job: StampLineJob): Promise<StampLineResult> {
  const { PDFDocument } = await import('pdf-lib');
  const text = job.text.trim();
  if (text.length < 1) {
    return { ok: false, code: 'INVALID_TEXT', message: 'Type the text to place first.' };
  }
  if (job.pages.length === 0) {
    return { ok: false, code: 'EMPTY', message: 'Select at least one page to place the text on.' };
  }
  if (
    !Number.isFinite(job.sizePt) ||
    job.sizePt < MIN_STAMP_SIZE_PT ||
    job.sizePt > MAX_STAMP_SIZE_PT ||
    !Number.isFinite(job.marginMm) ||
    job.marginMm < 0 ||
    job.marginMm > MAX_STAMP_MARGIN_MM
  ) {
    return {
      ok: false,
      code: 'INVALID_OPTIONS',
      message: `Choose a size between ${MIN_STAMP_SIZE_PT} and ${MAX_STAMP_SIZE_PT} points and a margin up to ${MAX_STAMP_MARGIN_MM} mm.`,
    };
  }
  if (!looksLikePdf(job.bytes)) {
    return { ok: false, code: 'NOT_PDF', message: `"${job.name}" is not a PDF file.` };
  }

  let pdf;
  try {
    pdf = await PDFDocument.load(job.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return {
        ok: false,
        code: 'ENCRYPTED',
        message: `"${job.name}" is password protected. Remove the password first, then stamp it.`,
      };
    }
    return {
      ok: false,
      code: 'CORRUPT',
      message: `"${job.name}" could not be read. The file may be damaged or incomplete.`,
    };
  }

  const pageCount = pdf.getPageCount();
  const unique = [...new Set(job.pages)];
  for (const pageNumber of unique) {
    if (pageNumber < 1 || pageNumber > pageCount) {
      return {
        ok: false,
        code: 'PAGE_OUT_OF_RANGE',
        message: `Page ${pageNumber} does not exist: this document has ${pageCount} page${pageCount === 1 ? '' : 's'}.`,
      };
    }
  }

  try {
    const overflowPages = await stampText({
      pdf,
      text,
      sizePt: job.sizePt,
      marginPt: job.marginMm * STAMP_MM_TO_PT,
      pages: unique,
      placement: job.placement,
    });
    return { ok: true, bytes: await pdf.save(), placed: unique.length, overflowPages };
  } catch {
    return {
      ok: false,
      code: 'FAILED',
      message: 'The text could not be written onto the pages. Try a smaller size.',
    };
  }
}
