// SPDX-License-Identifier: AGPL-3.0-or-later
// Inserts blank pages that match the size of the page they sit next to, so the blanks
// never change how the rest of the document prints.

import { looksLikePdf } from '../../lib/pdf.ts';

export interface InsertBlankFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface InsertBlankOptions {
  /** 0 = before the first page; N = after page N (so N = page count means at the end). */
  afterPage: number;
  count: number;
}

export type InsertBlankErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'INVALID_POSITION'
  | 'INVALID_COUNT'
  | 'FAILED';

export type InsertBlankResult =
  | { ok: true; bytes: Uint8Array; inserted: number; newPageCount: number }
  | { ok: false; code: InsertBlankErrorCode; message: string };

export const MAX_INSERT_COUNT = 100;

function failure(code: InsertBlankErrorCode, message: string): InsertBlankResult {
  return { ok: false, code, message };
}

export async function insertBlankPages(
  input: InsertBlankFileInput,
  options: InsertBlankOptions,
): Promise<InsertBlankResult> {
  if (!looksLikePdf(input.bytes)) {
    return failure('NOT_PDF', `"${input.name}" is not a PDF file.`);
  }
  if (!Number.isInteger(options.count) || options.count < 1 || options.count > MAX_INSERT_COUNT) {
    return failure(
      'INVALID_COUNT',
      `Insert between 1 and ${MAX_INSERT_COUNT} blank pages.`,
    );
  }

  let pdf;
  try {
    // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file is chosen.
        const { PDFDocument } = await import('pdf-lib');

    pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return failure(
        'ENCRYPTED',
        `"${input.name}" is password protected. Remove the password first, then insert blanks.`,
      );
    }
    return failure(
      'CORRUPT',
      `"${input.name}" could not be read. The file may be damaged or incomplete.`,
    );
  }

  const pageCount = pdf.getPageCount();
  if (pageCount === 0) {
    return failure('CORRUPT', 'This PDF has no pages, so there is nothing to insert next to.');
  }
  if (!Number.isInteger(options.afterPage) || options.afterPage < 0 || options.afterPage > pageCount) {
    return failure(
      'INVALID_POSITION',
      `Insert after a page between 0 and ${pageCount} (0 puts blanks before the first page).`,
    );
  }

  try {
    // The blank inherits the size of the page it will sit next to: page 1 when inserting
    // at the start, otherwise the page it follows.
    const neighbour = pdf.getPage(Math.max(0, options.afterPage - 1));
    const size = neighbour.getSize();
    for (let index = 0; index < options.count; index += 1) {
      pdf.insertPage(options.afterPage + index, [size.width, size.height]);
    }
    return {
      ok: true,
      bytes: await pdf.save(),
      inserted: options.count,
      newPageCount: pdf.getPageCount(),
    };
  } catch {
    return failure('FAILED', 'The blank pages could not be inserted. Try again.');
  }
}
