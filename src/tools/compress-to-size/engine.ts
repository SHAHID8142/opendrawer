// SPDX-License-Identifier: AGPL-3.0-or-later
// Hits a target file size: lossless rebuild first, then progressively coarser rasterised
// rebuilds. Pages become images, so the UI must say text stops being selectable.

import { PDFDocument } from 'pdf-lib';
import { looksLikePdf } from '../../lib/pdf.ts';
import { runQpdf } from '../../lib/qpdf.ts';
import { RASTER_LADDER, fitsTarget, keepSmaller, type Attempt } from './planner.ts';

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

// Same ceilings as the rasterising tools: a hostile selection must not hang the tab.
// This tool re-renders the whole document up to five times, so the page cap is tighter.
export const MAX_RASTER_PAGES = 100;
const MAX_PIXELS_PER_PAGE = 40_000_000;
// Duplicated from compress-pdf rather than imported: a tool folder owns its engine wiring.
const LOSSLESS_ARGS = [
  '--object-streams=generate',
  '--recompress-flate',
  '--compression-level=9',
  '--stream-data=compress',
];

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('The browser could not encode a page as JPEG.'));
          return;
        }
        blob.arrayBuffer().then(
          (buffer) => resolve(new Uint8Array(buffer)),
          () => reject(new Error('The rendered page could not be read back.')),
        );
      },
      'image/jpeg',
      quality,
    );
  });
}

/** Rasterise every page at one ladder stage and rebuild a PDF of JPEG pages. */
async function rasterRebuild(source: Uint8Array, attempt: Attempt): Promise<Uint8Array> {
  const pdfjs = await import('pdfjs-dist');
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const loading = pdfjs.getDocument({ data: source.slice(), useSystemFonts: false });
  try {
    const pdfDocument = await loading.promise;
    const output = await PDFDocument.create();
    const scale = attempt.dpi / 72;
    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
      const page = await pdfDocument.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });
      const pixels = Math.round(viewport.width * viewport.height);
      if (pixels > MAX_PIXELS_PER_PAGE) {
        throw new Error(
          `Page ${pageNumber} is too large to render at ${attempt.dpi} DPI (${(pixels / 1_000_000).toFixed(1)} megapixels).`,
        );
      }
      const canvas = document.createElement('canvas');
      try {
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('This browser did not provide a drawing surface.');
        context.fillStyle = 'white';
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        const jpeg = await canvasToJpeg(canvas, attempt.quality);
        const image = await output.embedJpg(jpeg);
        // Keep the original page size in points so the print dimensions do not change.
        const rebuilt = output.addPage([base.width, base.height]);
        rebuilt.drawImage(image, { x: 0, y: 0, width: base.width, height: base.height });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    return await output.save();
  } finally {
    await loading.destroy();
  }
}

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

  let stage = 1;
  onStage(stage, 'Lossless rebuild');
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

  for (const attempt of RASTER_LADDER) {
    stage += 1;
    onStage(stage, attempt.label);
    let bytes: Uint8Array;
    try {
      bytes = await rasterRebuild(input.bytes, attempt);
    } catch (cause) {
      return {
        ok: false,
        code: 'FAILED',
        message: cause instanceof Error ? cause.message : 'A page could not be rendered.',
      };
    }
    if (fitsTarget(bytes.length, targetBytes)) {
      return {
        ok: true,
        before: input.bytes.length,
        outcome: { bytes, reached: true, label: attempt.label, stagesTried: stage },
      };
    }
    best = keepSmaller(best, { bytes, reached: false, label: attempt.label, stagesTried: stage });
  }

  return { ok: true, before: input.bytes.length, outcome: best };
}
