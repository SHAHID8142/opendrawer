// SPDX-License-Identifier: AGPL-3.0-or-later
// Draws a text line onto chosen pages in a Helvetica font. The text becomes part of the
// page content stream: it is not a removable layer and not redaction.

import { grayscale, PDFDocument, StandardFonts } from 'pdf-lib';
import { looksLikePdf } from '../../lib/pdf.ts';
import { MM_TO_PT } from '../add-image/engine.ts';
import {
  MAX_MARGIN_MM,
  MAX_SIZE_PT,
  MAX_TEXT_LENGTH,
  MIN_SIZE_PT,
  nonLatinSample,
  placeText,
  type TextPlacement,
} from './placement.ts';

export interface AddTextFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface AddTextOptions {
  text: string;
  placement: TextPlacement;
  /** Font size in points. */
  sizePt: number;
  marginMm: number;
  pages: number[];
}

export type AddTextErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'INVALID_TEXT'
  | 'EMPTY'
  | 'PAGE_OUT_OF_RANGE'
  | 'INVALID_OPTIONS'
  | 'FAILED';

export type AddTextResult =
  | { ok: true; bytes: Uint8Array; placed: number; overflowPages: number }
  | { ok: false; code: AddTextErrorCode; message: string };

function failure(code: AddTextErrorCode, message: string): AddTextResult {
  return { ok: false, code, message };
}

export async function addTextToPdf(
  input: AddTextFileInput,
  options: AddTextOptions,
): Promise<AddTextResult> {
  const text = options.text.trim();
  if (text.length < 1) {
    return failure('INVALID_TEXT', 'Type the text to place first.');
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return failure('INVALID_TEXT', `Keep the text under ${MAX_TEXT_LENGTH} characters.`);
  }
  const offenders = nonLatinSample(text);
  if (offenders.length > 0) {
    return failure(
      'INVALID_TEXT',
      `The built-in font covers Latin letters only. These characters cannot be placed yet: ${offenders.join(' ')}`,
    );
  }
  if (options.pages.length === 0) {
    return failure('EMPTY', 'Select at least one page to place the text on.');
  }
  if (
    !Number.isFinite(options.sizePt) ||
    options.sizePt < MIN_SIZE_PT ||
    options.sizePt > MAX_SIZE_PT ||
    !Number.isFinite(options.marginMm) ||
    options.marginMm < 0 ||
    options.marginMm > MAX_MARGIN_MM
  ) {
    return failure(
      'INVALID_OPTIONS',
      `Choose a size between ${MIN_SIZE_PT} and ${MAX_SIZE_PT} points and a margin up to ${MAX_MARGIN_MM} mm.`,
    );
  }
  if (!looksLikePdf(input.bytes)) {
    return failure('NOT_PDF', `"${input.name}" is not a PDF file.`);
  }

  let pdf;
  try {
    pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return failure(
        'ENCRYPTED',
        `"${input.name}" is password protected. Remove the password first, then add the text.`,
      );
    }
    return failure(
      'CORRUPT',
      `"${input.name}" could not be read. The file may be damaged or incomplete.`,
    );
  }

  const pageCount = pdf.getPageCount();
  const unique = [...new Set(options.pages)];
  for (const pageNumber of unique) {
    if (pageNumber < 1 || pageNumber > pageCount) {
      return failure(
        'PAGE_OUT_OF_RANGE',
        `Page ${pageNumber} does not exist: this document has ${pageCount} page${pageCount === 1 ? '' : 's'}.`,
      );
    }
  }

  try {
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const marginPt = options.marginMm * MM_TO_PT;
    let overflowPages = 0;
    for (const pageNumber of unique) {
      const page = pdf.getPage(pageNumber - 1);
      const box = page.getCropBox();
      const textWidth = font.widthOfTextAtSize(text, options.sizePt);
      const spot = placeText(box, textWidth, options.sizePt, marginPt, options.placement);
      if (spot.overflows) overflowPages += 1;
      page.drawText(text, {
        x: spot.x,
        y: spot.y,
        size: options.sizePt,
        font,
        color: grayscale(0),
      });
    }
    return { ok: true, bytes: await pdf.save(), placed: unique.length, overflowPages };
  } catch {
    return failure('FAILED', 'The text could not be written onto the pages. Try a smaller size.');
  }
}
