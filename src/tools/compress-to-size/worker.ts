// SPDX-License-Identifier: AGPL-3.0-or-later
// The raster ladder for compress-to-size, running in its own module worker so the main
// thread never renders a page. PDF.js renders into OffscreenCanvas surfaces and pdf-lib
// rebuilds the document here; only the result bytes travel back.

import { PDFDocument } from 'pdf-lib';
import { RASTER_LADDER, fitsTarget, keepSmaller } from './planner.ts';
import { STANDARD_FONT_DATA_URL } from '../../lib/pdfjs-assets.ts';

export interface RasterRequest {
  id: number;
  bytes: ArrayBuffer;
  targetBytes: number;
}

export type RasterWorkerMessage =
  | { type: 'stage'; id: number; stage: number; label: string }
  | {
      type: 'done';
      id: number;
      bytes: ArrayBuffer;
      reached: boolean;
      label: string;
      stagesTried: number;
    }
  | { type: 'error'; id: number; code: 'PIXELS' | 'FAILED'; message: string };

const MAX_PIXELS_PER_PAGE = 40_000_000;

// This module runs in a dedicated worker; the DOM lib defaults  to window typing.
type DedicatedWorkerGlobalScope = { postMessage(message: unknown, transfer?: Transferable[]): void; addEventListener(type: 'message', listener: (event: MessageEvent<RasterRequest>) => void): void; };
const scope = self as unknown as DedicatedWorkerGlobalScope;
const post = (message: RasterWorkerMessage, transfer?: Transferable[]): void => {
  scope.postMessage(message, transfer ?? []);
};

async function canvasToJpeg(canvas: OffscreenCanvas, quality: number): Promise<Uint8Array> {
  // TS 6 disputes the OffscreenCanvas convertToBlob overload; the runtime is standard.
  const convertible = canvas as unknown as {
    convertToBlob(options: { type: string; quality: number }): Promise<Blob>;
  };
  const blob = await convertible.convertToBlob({ type: 'image/jpeg', quality });
  return new Uint8Array(await blob.arrayBuffer());
}

/** Renders every page at one ladder stage and rebuilds a PDF of JPEG pages. */
async function rasterRebuild(source: Uint8Array, dpi: number, quality: number): Promise<Uint8Array> {
  const pdfjs = await import('pdfjs-dist');
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const loading = pdfjs.getDocument({ data: source.slice(), useSystemFonts: false, standardFontDataUrl: '/standard-fonts/' });
  try {
    const pdfDocument = await loading.promise;
    const output = await PDFDocument.create();
    const scale = dpi / 72;
    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
      const page = await pdfDocument.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });
      const pixels = Math.round(viewport.width * viewport.height);
      if (pixels > MAX_PIXELS_PER_PAGE) {
        throw new Error(
          `Page \${pageNumber} is too large to render at \${dpi} DPI (\${(pixels / 1_000_000).toFixed(1)} megapixels).`,
        );
      }
      const canvas = new OffscreenCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      // PDF.js types the parameter as a DOM canvas context; the 2D API is identical.
      const context = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, canvasContext: context, viewport }).promise;
      const jpeg = await canvasToJpeg(canvas, quality);
      const image = await output.embedJpg(jpeg);
      // Keep the original page size in points so the print dimensions do not change.
      const rebuilt = output.addPage([base.width, base.height]);
      rebuilt.drawImage(image, { x: 0, y: 0, width: base.width, height: base.height });
      page.cleanup();
    }
    return await output.save();
  } finally {
    await loading.destroy();
  }
}

async function runLadder(request: RasterRequest): Promise<RasterWorkerMessage> {
  const source = new Uint8Array(request.bytes);
  let best: { bytes: Uint8Array; reached: boolean; label: string; stagesTried: number } | null = null;
  let stage = 0;
  for (const attempt of RASTER_LADDER) {
    stage += 1;
    post({ type: 'stage', id: request.id, stage, label: attempt.label });
    let bytes: Uint8Array;
    try {
      bytes = await rasterRebuild(source, attempt.dpi, attempt.quality);
    } catch (cause) {
      return {
        type: 'error',
        id: request.id,
        code: 'FAILED',
        message: cause instanceof Error ? cause.message : 'A page could not be rendered.',
      };
    }
    if (fitsTarget(bytes.length, request.targetBytes)) {
      // TS 6 widens .buffer to ArrayBufferLike; the transfer list needs the exact type.
      const transfer = bytes.buffer as ArrayBuffer;
      return {
        type: 'done',
        id: request.id,
        bytes: transfer,
        reached: true,
        label: attempt.label,
        stagesTried: stage,
      };
    }
    best = keepSmaller(best, { bytes, reached: false, label: attempt.label, stagesTried: stage });
  }
  if (best === null) {
    return { type: 'error', id: request.id, code: 'FAILED', message: 'Nothing could be rendered.' };
  }
  // TS 6 widens .buffer to ArrayBufferLike; the transfer list needs the exact type.
  const transfer = best.bytes.buffer as ArrayBuffer;
  return {
    type: 'done',
    id: request.id,
    bytes: transfer,
    reached: best.reached,
    label: best.label,
    stagesTried: best.stagesTried,
  };
}

scope.addEventListener('message', (event: MessageEvent<RasterRequest>) => {
  void runLadder(event.data).then((message) => {
    if (message.type === 'done') {
      // TS 6 widens .buffer to ArrayBufferLike; the transfer list needs the exact type.
      const transfer = message.bytes as ArrayBuffer;
      post(message, [transfer]);
      return;
    }
    post(message);
  });
});
