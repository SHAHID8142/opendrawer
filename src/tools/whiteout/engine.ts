// SPDX-License-Identifier: AGPL-3.0-or-later
// Whiteout geometry and drawing: paints opaque white rectangles OVER the page content.
// This does NOT destroy anything — the text underneath stays in the file and stays
// selectable. Only Redact destroys content; every surface of the tool says so.

import { PDF_WHITEOUT_CHANNELS } from '../../lib/pdf-ink.ts';
import { looksLikePdf } from '../../lib/pdf.ts';

export interface WhiteoutFileInput {
  name: string;
  bytes: Uint8Array;
}

export type WhiteoutErrorCode =
  | 'NO_AREAS'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'FAILED';

export type WhiteoutResult =
  | { ok: true; bytes: Uint8Array; pages: number; paintedPages: number; areas: number }
  | { ok: false; code: WhiteoutErrorCode; message: string };

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** A drag smaller than this many canvas pixels is treated as a click, not a box. */
export const MIN_RECT = 3;

function failure(code: WhiteoutErrorCode, message: string): WhiteoutResult {
  return { ok: false, code, message };
}

export function normalizeRect(
  start: Point,
  end: Point,
  canvasWidth: number,
  canvasHeight: number,
): NormalizedRect | null {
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

export function totalAreas(byPage: Record<number, NormalizedRect[]>): number {
  return Object.values(byPage).reduce((sum, rects) => sum + rects.length, 0);
}

export async function applyWhiteout(
  input: WhiteoutFileInput,
  byPage: Record<number, NormalizedRect[]>,
): Promise<WhiteoutResult> {
  const areas = totalAreas(byPage);
  if (areas === 0) return failure('NO_AREAS', 'Draw at least one white box first.');
  if (!looksLikePdf(input.bytes)) {
    return failure('CORRUPT', `"${input.name}" is not a PDF file.`);
  }

  let pdf;
  // Loaded on use: pdf-lib is half a megabyte, and nobody needs it until they press Paint.
  const { PDFDocument, rgb: pdfRgb } = await import('pdf-lib');
  const white = pdfRgb(...PDF_WHITEOUT_CHANNELS);
  try {
    pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return failure(
        'ENCRYPTED',
        `"${input.name}" is password protected. Remove the password first, then whiteout areas.`,
      );
    }
    return failure('CORRUPT', `"${input.name}" could not be read. The file may be damaged or incomplete.`);
  }

  const pageCount = pdf.getPageCount();
  let paintedPages = 0;
  try {
    for (const [pageNumberKey, rects] of Object.entries(byPage)) {
      const pageNumber = Number(pageNumberKey);
      if (pageNumber < 1 || pageNumber > pageCount || rects.length === 0) continue;
      const page = pdf.getPage(pageNumber - 1);
      const box = page.getCropBox();
      for (const rect of rects) {
        // Normalised drag coordinates map onto the crop box in points.
        page.drawRectangle({
          x: box.x + rect.x * box.width,
          y: box.y + rect.y * box.height,
          width: rect.width * box.width,
          height: rect.height * box.height,
          color: white,
        });
      }
      paintedPages += 1;
    }
    return { ok: true, bytes: await pdf.save(), pages: pageCount, paintedPages, areas };
  } catch {
    return failure('FAILED', 'The white boxes could not be written. Try again.');
  }
}
