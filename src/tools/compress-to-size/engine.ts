// SPDX-License-Identifier: AGPL-3.0-or-later
// Hits a target file size: lossless rebuild first, then progressively coarser rasterised
// rebuilds run in a worker (OffscreenCanvas), so the tab never renders a page itself.

import { looksLikePdf } from '../../lib/pdf.ts';
import { runQpdf } from '../../lib/qpdf.ts';
import { fitsTarget, keepSmaller } from './planner.ts';
import { runRasterLadder } from './worker-client.ts';

export interface CompressToSizeInput {
  name: string;
  bytes: Uint8Array;
}

export type CompressToSizeErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'NO_PAGES'
  | 'TOO_MANY_PAGES'
  | 'FAILED';

export interface CompressOutcome {
  bytes: Uint8Array;
  /** True when the file fits the target; false when this is the smallest we could reach. */
  reached: boolean;
  /** Stage that produced these bytes, for the result copy. */
  label: string;
  stagesTried: number;
}

export type CompressToSizeResult =
  | { ok: true; before: number; outcome: CompressOutcome }
  | { ok: false; code: CompressToSizeErrorCode; message: string };

// Same ceiling as the rasterising tools: a hostile selection must not hang the tab.
// This tool re-renders the whole document up to five times, so the page cap is tighter.
export const MAX_RASTER_PAGES = 100;
// Duplicated from compress-pdf rather than imported: a tool folder owns its engine wiring.
const LOSSLESS_ARGS = [
  '--object-streams=generate',
  '--recompress-flate',
  '--compression-level=9',
  '--stream-data=compress',
];

export async function compressToSize(
  input: CompressToSizeInput,
  targetBytes: number,
  onStage: (stage: number, label: string) => void,
): Promise<CompressToSizeResult> {
  if (!looksLikePdf(input.bytes)) {
    return { ok: false, code: 'NOT_PDF', message: `"${input.name}" is not a PDF file.` };
  }
  let pdf;
  try {
    // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file is chosen.
        const { PDFDocument } = await import('pdf-lib');

    pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return {
        ok: false,
        code: 'ENCRYPTED',
        message: `"${input.name}" is password protected. Remove the password first, then compress it.`,
      };
    }
    return {
      ok: false,
      code: 'CORRUPT',
      message: `"${input.name}" could not be read. The file may be damaged; try Repair first.`,
    };
  }
  const pageCount = pdf.getPageCount();
  if (pageCount === 0) {
    return { ok: false, code: 'NO_PAGES', message: 'This PDF has no pages to compress.' };
  }

  onStage(1, 'Lossless rebuild');
  const lossless = await runQpdf(input.bytes, LOSSLESS_ARGS);
  if (!lossless.ok) {
    return { ok: false, code: 'FAILED', message: `qpdf could not optimise this file: ${lossless.message}` };
  }
  if (fitsTarget(lossless.bytes.length, targetBytes)) {
    return {
      ok: true,
      before: input.bytes.length,
      outcome: { bytes: lossless.bytes, reached: true, label: 'Lossless rebuild', stagesTried: 1 },
    };
  }
  // The lossless rebuild is the first and highest-quality fallback when nothing fits.
  let best: CompressOutcome = {
    bytes: lossless.bytes,
    reached: false,
    label: 'Lossless rebuild',
    stagesTried: 1,
  };

  if (pageCount > MAX_RASTER_PAGES) {
    return {
      ok: false,
      code: 'TOO_MANY_PAGES',
      message: `The lossless rebuild stays at ${Math.round(lossless.bytes.length / 1024)} KB and rasterising stops at ${MAX_RASTER_PAGES} pages; this document has ${pageCount}. Split it first, or use Compress PDF for lossless savings.`,
    };
  }

  const raster = await runRasterLadder({
    bytes: input.bytes,
    targetBytes,
    onStage: (stage, label) => onStage(stage + 1, label),
  });
  if ('error' in raster) {
    if (raster.error === 'PIXELS') {
      return { ok: false, code: 'TOO_MANY_PAGES', message: raster.message };
    }
    return { ok: false, code: 'FAILED', message: raster.message };
  }

  if (raster.reached && fitsTarget(raster.bytes.length, targetBytes)) {
    return {
      ok: true,
      before: input.bytes.length,
      outcome: {
        bytes: raster.bytes,
        reached: true,
        label: raster.label,
        stagesTried: raster.stagesTried + 1,
      },
    };
  }
  best = keepSmaller(best, {
    bytes: raster.bytes,
    reached: false,
    label: raster.label,
    stagesTried: raster.stagesTried + 1,
  });

  return { ok: true, before: input.bytes.length, outcome: best };
}
