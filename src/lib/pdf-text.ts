// SPDX-License-Identifier: AGPL-3.0-or-later
import { STANDARD_FONT_DATA_URL } from '../lib/pdfjs-assets.ts';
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

function failure(code: PdfTextErrorCode, message: string): { ok: false; code: PdfTextErrorCode; message: string } {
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

  const loading = pdfjs.getDocument({ data: bytes, useSystemFonts: false, standardFontDataUrl: '/standard-fonts/' });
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

export interface PdfTextLine {
  text: string;
  /** Largest font size on the visual line, in points. */
  size: number;
}

export type PdfLinesResult =
  | { ok: true; lines: PdfTextLine[]; pageCount: number }
  | { ok: false; code: PdfTextErrorCode; message: string };

/**
 * Reads visual lines with their dominant font size — the input markdown heuristics need.
 * Shares the loader and guards with readPdfText but keeps line structure.
 */
export async function readPdfLines(
  fileName: string,
  bytes: Uint8Array,
  onProgress: (done: number, total: number) => void,
): Promise<PdfLinesResult> {
  let pdfjs;
  try {
    pdfjs = await import('pdfjs-dist');
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
  } catch {
    return failure('FAILED', 'The PDF reader could not be loaded. Reload the page and try again.');
  }
  const loading = pdfjs.getDocument({ data: bytes, useSystemFonts: false, standardFontDataUrl: '/standard-fonts/' });
  let doc;
  try {
    doc = await loading.promise;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/password/i.test(message)) {
      return failure('ENCRYPTED', '"' + fileName + '" is password protected. Remove the password first.');
    }
    return failure('CORRUPT', '"' + fileName + '" could not be opened. The file may be damaged or incomplete.');
  }
  try {
    if (doc.numPages > MAX_PDF_TEXT_PAGES) {
      return failure('TOO_MANY_PAGES', 'That is ' + doc.numPages + ' pages. This reader stops at ' + MAX_PDF_TEXT_PAGES + ' pages at once. Split the document first.');
    }
    const lines: PdfTextLine[] = [];
    onProgress(0, doc.numPages);
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        let lineText = '';
        let lineSize = 0;
        for (const item of content.items) {
          if (!('str' in item)) continue;
          const size = 'transform' in item ? Math.hypot(item.transform[2], item.transform[3]) : 0;
          if (item.str === '') continue;
          if (item.hasEOL === true) {
            lineText += item.str;
            lineSize = Math.max(lineSize, size);
            if (lineText.trim() !== '') lines.push({ text: lineText.trim(), size: lineSize });
            lineText = '';
            lineSize = 0;
          } else {
            lineText += item.str;
            lineSize = Math.max(lineSize, size);
          }
        }
        if (lineText.trim() !== '') lines.push({ text: lineText.trim(), size: lineSize });
      } finally {
        page.cleanup();
      }
      onProgress(pageNumber, doc.numPages);
    }
    if (lines.length === 0) {
      return failure('NO_TEXT', '"' + fileName + '" has no selectable text. It is probably a scan or photographs of pages.');
    }
    return { ok: true, lines, pageCount: doc.numPages };
  } finally {
    await loading.destroy();
  }
}

export interface PdfTextRegion {
  /** Line text without control characters. */
  text: string;
  /** Baseline origin in PDF points, bottom-left origin. */
  x: number;
  y: number;
  /** Approximate rendered width and font size, in points. */
  width: number;
  size: number;
}

export interface PdfRegionPage {
  pageNumber: number;
  width: number;
  height: number;
  regions: PdfTextRegion[];
}

export type PdfRegionsResult =
  | { ok: true; pages: PdfRegionPage[] }
  | { ok: false; code: PdfTextErrorCode; message: string };

/**
 * Reads positioned text lines for the edit-text overlay: every visual line keeps its
 * baseline origin, rendered width and font size, so replacement text can land exactly
 * where the original was.
 */
export async function readPdfTextRegions(
  fileName: string,
  bytes: Uint8Array,
  onProgress: (done: number, total: number) => void,
): Promise<PdfRegionsResult> {
  let pdfjs;
  try {
    pdfjs = await import('pdfjs-dist');
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
  } catch {
    return failure('FAILED', 'The PDF reader could not be loaded. Reload the page and try again.');
  }
  const loading = pdfjs.getDocument({ data: bytes, useSystemFonts: false, standardFontDataUrl: '/standard-fonts/' });
  let doc;
  try {
    doc = await loading.promise;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/password/i.test(message)) {
      return failure('ENCRYPTED', '"' + fileName + '" is password protected. Remove the password first.');
    }
    return failure('CORRUPT', '"' + fileName + '" could not be opened. The file may be damaged or incomplete.');
  }
  try {
    if (doc.numPages > MAX_PDF_TEXT_PAGES) {
      return failure('TOO_MANY_PAGES', 'That is ' + doc.numPages + ' pages. This reader stops at ' + MAX_PDF_TEXT_PAGES + ' pages at once. Split the document first.');
    }
    const pages: PdfRegionPage[] = [];
    onProgress(0, doc.numPages);
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      try {
        const viewport = page.getViewport({ scale: 1 });
        const content = await page.getTextContent();
        const regions: PdfTextRegion[] = [];
        let lineText = '';
        let lineX = 0;
        let lineY = 0;
        let lineSize = 0;
        let lineWidth = 0;
        for (const item of content.items) {
          if (!('str' in item) || item.str === '') continue;
          const transform = 'transform' in item ? item.transform : [1, 0, 0, 1, 0, 0];
          const size = Math.hypot(transform[2], transform[3]) || 10;
          const startX = transform[4];
          const baselineY = transform[5];
          if (lineText === '') {
            lineX = startX;
            lineY = baselineY;
            lineSize = size;
          }
          lineText += item.str;
          lineWidth += 'width' in item && typeof item.width === 'number' ? item.width : item.str.length * size * 0.5;
          lineSize = Math.max(lineSize, size);
          if (item.hasEOL === true) {
            if (lineText.trim() !== '') {
              regions.push({ text: lineText.replace(/\s+$/, ''), x: lineX, y: lineY, width: lineWidth, size: lineSize });
            }
            lineText = '';
            lineWidth = 0;
            lineSize = 0;
          }
        }
        if (lineText.trim() !== '') {
          regions.push({ text: lineText.replace(/\s+$/, ''), x: lineX, y: lineY, width: lineWidth, size: lineSize });
        }
        pages.push({ pageNumber, width: viewport.width, height: viewport.height, regions });
      } finally {
        page.cleanup();
      }
      onProgress(pageNumber, doc.numPages);
    }
    const withText = pages.filter((page) => page.regions.length > 0);
    if (withText.length === 0) {
      return failure('NO_TEXT', '"' + fileName + '" has no selectable text. It is probably a scan or photographs of pages.');
    }
    return { ok: true, pages: withText };
  } finally {
    await loading.destroy();
  }
}
