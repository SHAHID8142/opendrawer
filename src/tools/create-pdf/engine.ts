// SPDX-License-Identifier: AGPL-3.0-or-later
// Creates a brand-new PDF of blank or lightly labelled pages in A4 or US Letter.
// v1 keeps the promise small: count, size, optional title on page one.


export interface CreatePdfOptions {
  pageCount: number;
  size: 'a4' | 'letter';
  /** Optional text drawn near the top of the first page, like a document title. */
  title: string;
}

export interface CreatePdfFileInput {
  name: string;
}

export type CreatePdfErrorCode = 'INVALID_COUNT' | 'INVALID_SIZE' | 'INVALID_TEXT' | 'FAILED';

export type CreatePdfResult =
  | { ok: true; bytes: Uint8Array; pages: number; sizeLabel: string }
  | { ok: false; code: CreatePdfErrorCode; message: string };

export const PAGE_SIZES = {
  a4: { width: 595.28, height: 841.89, label: 'A4 (210 × 297 mm)' },
  letter: { width: 612, height: 792, label: 'US Letter (8.5 × 11 in)' },
} as const;

export const MIN_PAGES = 1;
export const MAX_PAGES = 500;
export const MAX_TITLE_LENGTH = 80;

function failure(code: CreatePdfErrorCode, message: string): CreatePdfResult {
  return { ok: false, code, message };
}

export async function createPdfDocument(
  _input: CreatePdfFileInput,
  options: CreatePdfOptions,
): Promise<CreatePdfResult> {
  if (!Number.isInteger(options.pageCount) || options.pageCount < MIN_PAGES || options.pageCount > MAX_PAGES) {
    return failure('INVALID_COUNT', `Create between ${MIN_PAGES} and ${MAX_PAGES} pages.`);
  }
  const size = PAGE_SIZES[options.size];
  if (!size) {
    return failure('INVALID_SIZE', 'Choose A4 or US Letter.');
  }
  const title = options.title.trim();
  if (title.length > MAX_TITLE_LENGTH) {
    return failure('INVALID_TEXT', `Keep the title under ${MAX_TITLE_LENGTH} characters.`);
  }
  const offenders: string[] = [];
  for (const char of title) {
    const code = char.codePointAt(0) ?? 0;
    const printableLatin = (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
    if (!printableLatin && !offenders.includes(char) && offenders.length < 3) offenders.push(char);
  }
  if (offenders.length > 0) {
    return failure('INVALID_TEXT', `The built-in font covers Latin letters only; remove: ${offenders.join(' ')}`);
  }

  try {
    // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file is chosen.
        const { PDFDocument, StandardFonts, grayscale } = await import('pdf-lib');

    const pdf = await PDFDocument.create();
    for (let index = 0; index < options.pageCount; index += 1) {
      pdf.addPage([size.width, size.height]);
    }
    if (title !== '') {
      const font = await pdf.embedFont(StandardFonts.HelveticaBold);
      pdf.getPages()[0]?.drawText(title, {
        x: 56,
        y: size.height - 84,
        size: 18,
        font,
        color: grayscale(0),
      });
    }
    return { ok: true, bytes: await pdf.save(), pages: options.pageCount, sizeLabel: size.label };
  } catch {
    return failure('FAILED', 'The document could not be written. Try again with fewer pages.');
  }
}
