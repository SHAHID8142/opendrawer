// SPDX-License-Identifier: AGPL-3.0-or-later
// edit-text engine: covers the original line with a page-background patch and draws the
// replacement in matched-size Helvetica at the same baseline. Font matching is approximate
// and non-white page backgrounds show the patch — the UI says both up front.

import { looksLikePdf } from '../../lib/pdf.ts';
import { fitReplacement } from './layout.ts';

export interface EditTextFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface EditLineRequest {
  pageNumber: number;
  /** The original line's box, in PDF points (baseline origin). */
  region: { x: number; y: number; width: number; size: number };
  replacement: string;
}

export type EditTextErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'INVALID_TEXT'
  | 'PAGE_OUT_OF_RANGE'
  | 'FAILED';

export interface EditTextOk {
  bytes: Uint8Array;
  fittedSize: number;
  stillTooWide: boolean;
}

export type EditTextResult =
  | ({ ok: true } & EditTextOk)
  | { ok: false; code: EditTextErrorCode; message: string };

export const MAX_REPLACEMENT_LENGTH = 300;

function failure(code: EditTextErrorCode, message: string): EditTextResult {
  return { ok: false, code, message };
}

export async function editPdfLine(
  input: EditTextFileInput,
  request: EditLineRequest,
): Promise<EditTextResult> {
  const replacement = request.replacement.replace(/\s+/g, ' ').trim();
  if (replacement.length === 0) {
    return failure('INVALID_TEXT', 'Type the replacement text first.');
  }
  if (replacement.length > MAX_REPLACEMENT_LENGTH) {
    return failure('INVALID_TEXT', `Keep the replacement under ${MAX_REPLACEMENT_LENGTH} characters.`);
  }
  if (!looksLikePdf(input.bytes)) {
    return failure('NOT_PDF', `"${input.name}" is not a PDF file.`);
  }

  // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file is chosen.
  const { PDFDocument, StandardFonts, grayscale } = await import('pdf-lib');

  let pdf;
  try {
    pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return failure(
        'ENCRYPTED',
        `"${input.name}" is password protected. Remove the password first, then edit the text.`,
      );
    }
    return failure('CORRUPT', `"${input.name}" could not be read. The file may be damaged or incomplete.`);
  }

  const pageCount = pdf.getPageCount();
  if (request.pageNumber < 1 || request.pageNumber > pageCount) {
    return failure(
      'PAGE_OUT_OF_RANGE',
      `Page ${request.pageNumber} does not exist: this document has ${pageCount} page${pageCount === 1 ? '' : 's'}.`,
    );
  }

  try {
    const page = pdf.getPage(request.pageNumber - 1);
    const box = page.getCropBox();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const fitted = fitReplacement(request.region.width, request.region.size, replacement, (text, size) =>
      font.widthOfTextAtSize(text, size),
    );

    // The patch is the page background; padding swallows descenders and antialiasing.
    page.drawRectangle({
      x: box.x + request.region.x - 1,
      y: box.y + request.region.y - 1,
      width: request.region.width + 2,
      height: request.region.size + 2,
      color: grayscale(1),
    });
    page.drawText(replacement, {
      x: box.x + request.region.x,
      y: box.y + request.region.y,
      size: fitted.size,
      font,
      color: grayscale(0),
    });
    return {
      ok: true,
      bytes: await pdf.save(),
      fittedSize: fitted.size,
      stillTooWide: fitted.stillTooWide,
    };
  } catch {
    return failure('FAILED', 'The edited page could not be written. Try shorter replacement text.');
  }
}
