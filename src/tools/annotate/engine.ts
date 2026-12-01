// SPDX-License-Identifier: AGPL-3.0-or-later
// Annotate: draws highlight, underline and strikethrough marks onto chosen pages.
// v1 draws marks as page content — they are not removable annotation objects, and there
// are no sticky notes yet. The UI states both limits.

import { looksLikePdf } from '../../lib/pdf.ts';
import { PDF_HIGHLIGHT_CHANNELS, PDF_MARK_RED_CHANNELS } from '../../lib/pdf-ink.ts';

export interface AnnotateFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface AnnotateRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export type MarkMode = 'highlight' | 'underline' | 'strike';

export interface AnnotateOptions {
  mode: MarkMode;
  /** Normalised drag boxes per page number. */
  byPage: Record<number, AnnotateRect[]>;
}

export type AnnotateErrorCode =
  | 'NO_AREAS'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'FAILED';

export type AnnotateResult =
  | { ok: true; bytes: Uint8Array; pages: number; markedPages: number; marks: number }
  | { ok: false; code: AnnotateErrorCode; message: string };

/** A drag smaller than this many canvas pixels is treated as a click, not a mark. */
export const MIN_RECT = 3;

function failure(code: AnnotateErrorCode, message: string): AnnotateResult {
  return { ok: false, code, message };
}

export function normalizeRect(
  start: Point,
  end: Point,
  canvasWidth: number,
  canvasHeight: number,
): AnnotateRect | null {
  const width = canvasWidth || 1;
  const height = canvasHeight || 1;
  const x1 = Math.max(0, Math.min(start.x, end.x) / width);
  const x2 = Math.min(1, Math.max(start.x, end.x) / width);
  const y1 = Math.max(0, Math.min(start.y, end.y) / height);
  const y2 = Math.min(1, Math.max(start.y, end.y) / height);
  const rectWidth = x2 - x1;
  const rectHeight = y2 - y1;
  if (rectWidth * width < MIN_RECT || rectHeight * height < MIN_RECT) return null;
  return { x: x1, y: y1, width: rectWidth, height: rectHeight };
}

export function totalMarks(byPage: Record<number, AnnotateRect[]>): number {
  return Object.values(byPage).reduce((sum, rects) => sum + rects.length, 0);
}

export async function applyMarks(
  input: AnnotateFileInput,
  options: AnnotateOptions,
): Promise<AnnotateResult> {
  const marks = totalMarks(options.byPage);
  if (marks === 0) return failure('NO_AREAS', 'Draw at least one mark first.');
  if (!looksLikePdf(input.bytes)) {
    return failure('CORRUPT', `"${input.name}" is not a PDF file.`);
  }

  // Loaded on use: pdf-lib is half a megabyte and no page needs it before a file arrives.
  const { PDFDocument, rgb: pdfRgb } = await import('pdf-lib');
  const inks = {
    highlight: pdfRgb(...PDF_HIGHLIGHT_CHANNELS),
    strike: pdfRgb(...PDF_MARK_RED_CHANNELS),
    underline: pdfRgb(...PDF_MARK_RED_CHANNELS),
  };

  let pdf;
  try {
    pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return failure(
        'ENCRYPTED',
        `"${input.name}" is password protected. Remove the password first, then annotate it.`,
      );
    }
    return failure('CORRUPT', `"${input.name}" could not be read. The file may be damaged or incomplete.`);
  }

  const pageCount = pdf.getPageCount();
  let markedPages = 0;
  try {
    for (const [pageKey, rects] of Object.entries(options.byPage)) {
      const pageNumber = Number(pageKey);
      if (pageNumber < 1 || pageNumber > pageCount || rects.length === 0) continue;
      const page = pdf.getPage(pageNumber - 1);
      const box = page.getCropBox();
      for (const rect of rects) {
        const x = box.x + rect.x * box.width;
        const width = rect.width * box.width;
        if (options.mode === 'highlight') {
          page.drawRectangle({
            x,
            y: box.y + rect.y * box.height,
            width,
            height: rect.height * box.height,
            color: inks.highlight,
            opacity: 0.4,
          });
        } else {
          // Underline sits just under the box; strikethrough cuts through its middle.
          const thickness = Math.max(1.2, box.height * 0.004);
          const y =
            options.mode === 'underline'
              ? box.y + rect.y * box.height + 1
              : box.y + (rect.y + rect.height / 2) * box.height - thickness / 2;
          page.drawRectangle({
            x,
            y,
            width,
            height: thickness,
            color: inks[options.mode],
          });
        }
      }
      markedPages += 1;
    }
    return { ok: true, bytes: await pdf.save(), pages: pageCount, markedPages, marks };
  } catch {
    return failure('FAILED', 'The marks could not be written. Try again.');
  }
}
