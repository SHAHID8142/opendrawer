// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads the selectable text of a PDF via PDF.js, loaded on demand. A focused version of
// the extract-text reader for tools that need plain page text, not download options.

export type PdfTextErrorCode =
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'NO_TEXT'
  | 'UNREADABLE_TEXT'
  | 'TOO_MANY_PAGES'
  | 'FAILED';

export type PdfTextResult =
  | { ok: true; text: string; pageCount: number }
  | { ok: false; code: PdfTextErrorCode; message: string };

export const MAX_PDF_TEXT_PAGES = 200;

function failure(code: PdfTextErrorCode, message: string): PdfTextResult {
  return { ok: false, code, message };
}

export async function readPdfText(
  fileName: string,
  bytes: Uint8Array,
  onProgress: (done: number, total: number) => void,
): Promise<PdfTextResult> {
  let pdfjs;
  try {
    pdfjs = await import('pdfjs-dist');
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
  } catch {
    return failure('FAILED', 'The PDF reader could not be loaded. Reload the page and try again.');
  }

  const loading = pdfjs.getDocument({ data: bytes, useSystemFonts: false });
  let document;
  try {
    document = await loading.promise;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/password/i.test(message)) {
      return failure('ENCRYPTED', `"${fileName}" is password protected. Remove the password first.`);
    }
    return failure('CORRUPT', `"${fileName}" could not be opened. The file may be damaged or incomplete.`);
  }

  try {
    if (document.numPages > MAX_PDF_TEXT_PAGES) {
      return failure(
        'TOO_MANY_PAGES',
        `That is ${document.numPages} pages. This reader stops at ${MAX_PDF_TEXT_PAGES} pages at once. Split the document first.`,
      );
    }
    const pages: string[] = [];
    let emptyPages = 0;
    onProgress(0, document.numPages);
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        const items = content.items.filter((item): item is typeof item & { str: string } => 'str' in item);
        const text = items
          .map((item) => item.str)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (text === '') emptyPages += 1;
        pages.push(text);
      } finally {
        page.cleanup();
      }
      onProgress(pageNumber, document.numPages);
    }

    if (emptyPages === document.numPages) {
      return failure(
        'NO_TEXT',
        `"${fileName}" has no selectable text. It is probably a scan or photographs of pages; this tool does not read text from images.`,
      );
    }
    return { ok: true, text: pages.join('\n\n'), pageCount: document.numPages };
  } catch {
    return failure(
      'FAILED',
      'The text could not be read. Some pages may use fonts this reader cannot decode.',
    );
  } finally {
    await loading.destroy();
  }
}
