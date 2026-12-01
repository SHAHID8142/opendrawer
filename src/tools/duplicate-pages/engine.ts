// SPDX-License-Identifier: AGPL-3.0-or-later
// Duplicates chosen PDF pages in place by copying the page sequence with repeats after each pick.

import { looksLikePdf } from '../../lib/pdf.ts';

export interface DuplicateInput {
  name: string;
  bytes: Uint8Array;
}

export type DuplicateErrorCode =
  | 'EMPTY'
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'INVALID_SELECTION'
  | 'TOO_LARGE'
  | 'FAILED';

export type DuplicateResult =
  | { ok: true; bytes: Uint8Array; originalPages: number; addedPages: number }
  | { ok: false; code: DuplicateErrorCode; message: string };

// Page copies are cheap per page but the output buffer grows with the total; the cap
// keeps a hostile selection from building a file the tab cannot hold.
export const MAX_OUTPUT_PAGES = 1000;

function failure(code: DuplicateErrorCode, message: string): DuplicateResult {
  return { ok: false, code, message };
}

export async function duplicatePdf(
  input: DuplicateInput,
  selections: number[],
): Promise<DuplicateResult> {
  // Loaded on use: pdf-lib is half a megabyte, and nobody needs pdf-lib until a file is chosen.
  const { PDFDocument } = await import('pdf-lib');
  if (selections.length === 0) {
    return failure('EMPTY', 'Choose at least one page to duplicate.');
  }
  if (!looksLikePdf(input.bytes)) {
    return failure('NOT_PDF', `"${input.name}" is not a PDF file.`);
  }

  let source;
  try {
    source = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return failure(
        'ENCRYPTED',
        `"${input.name}" is password protected. Remove the password first, then duplicate pages.`,
      );
    }
    return failure(
      'CORRUPT',
      `"${input.name}" could not be read. The file may be damaged or incomplete.`,
    );
  }

  const pageCount = source.getPageCount();
  const picked = [...new Set(selections)];
  if (picked.some((page) => page < 1 || page > pageCount)) {
    return failure(
      'INVALID_SELECTION',
      `Pages must be between 1 and ${pageCount}: this document has ${pageCount} page${pageCount === 1 ? '' : 's'}.`,
    );
  }
  if (pageCount + picked.length > MAX_OUTPUT_PAGES) {
    return failure(
      'TOO_LARGE',
      `Duplicating ${picked.length} pages would make ${pageCount + picked.length}. The limit is ${MAX_OUTPUT_PAGES} pages; duplicate fewer or split the file first.`,
    );
  }

  // Each selected page appears twice in a row; everything else keeps its position.
  const selected = new Set(picked);
  const order: number[] = [];
  for (let page = 1; page <= pageCount; page += 1) {
    order.push(page);
    if (selected.has(page)) order.push(page);
  }

  try {
    const output = await PDFDocument.create();
    const copied = await output.copyPages(
      source,
      order.map((page) => page - 1),
    );
    for (const page of copied) output.addPage(page);
    return { ok: true, bytes: await output.save(), originalPages: pageCount, addedPages: picked.length };
  } catch {
    return failure('FAILED', 'The pages could not be duplicated. Try again with fewer pages.');
  }
}
