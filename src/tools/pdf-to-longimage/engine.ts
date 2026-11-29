// SPDX-License-Identifier: AGPL-3.0-or-later
// Stacks every PDF page into one tall image, one page rendered at a time with the canvas
// buffers released between steps. The ceilings come from plan.ts.

import { MAX_PAGES, planLongImage, type LongImagePlan } from './plan.ts';
import { STANDARD_FONT_DATA_URL } from '../../lib/pdfjs-assets.ts';

export type LongImageErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'NO_PAGES'
  | 'TOO_MANY_PAGES'
  | 'TOO_TALL'
  | 'INVALID_WIDTH'
  | 'FAILED';

export type LongImageResult =
  | { ok: true; blob: Blob; pages: number; width: number; height: number }
  | { ok: false; code: LongImageErrorCode; message: string };

export type LongImageFormat = 'png' | 'jpeg';

function canvasToBlob(canvas: HTMLCanvasElement, format: LongImageFormat): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob),
      format === 'png' ? 'image/png' : 'image/jpeg',
      format === 'png' ? undefined : 0.9,
    );
  });
}

export async function renderLongImage(
  file: File,
  targetWidth: number,
  format: LongImageFormat,
  onProgress: (done: number, total: number) => void,
): Promise<LongImageResult> {
  const pdfjs = await import('pdfjs-dist');
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const loading = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: false, standardFontDataUrl: '/standard-fonts/' });
  let doc;
  try {
    doc = await loading.promise;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/password/i.test(message)) {
      return { ok: false, code: 'ENCRYPTED', message: `"${file.name}" is password protected. Remove the password first.` };
    }
    return { ok: false, code: 'CORRUPT', message: `"${file.name}" could not be opened. The file may be damaged or incomplete.` };
  }

  try {
    if (doc.numPages > MAX_PAGES) {
      return {
        ok: false,
        code: 'TOO_MANY_PAGES',
        message: `That is ${doc.numPages} pages. This tool stacks up to ${MAX_PAGES} pages at once. Split the document first.`,
      };
    }
    const sizes = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      sizes.push({ width: base.width, height: base.height });
      page.cleanup();
    }
    const plan = planLongImage(sizes, targetWidth);
    if (!plan.ok) {
      return { ok: false, code: plan.code, message: plan.message };
    }

    const tall = document.createElement('canvas');
    tall.width = plan.plan.canvasWidth;
    tall.height = plan.plan.canvasHeight;
    const context = tall.getContext('2d');
    if (!context) {
      return { ok: false, code: 'FAILED', message: 'This browser did not provide a drawing surface.' };
    }
    if (format === 'jpeg') {
      context.fillStyle = 'white';
      context.fillRect(0, 0, tall.width, tall.height);
    }

    let offsetY = 0;
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      try {
        const viewport = page.getViewport({ scale: plan.plan.scale });
        const sheet = document.createElement('canvas');
        sheet.width = Math.ceil(viewport.width);
        sheet.height = Math.ceil(viewport.height);
        const sheetContext = sheet.getContext('2d');
        if (!sheetContext) {
          return { ok: false, code: 'FAILED', message: 'This browser did not provide a drawing surface.' };
        }
        await page.render({ canvas: sheet, canvasContext: sheetContext, viewport }).promise;
        context.drawImage(sheet, 0, offsetY);
        offsetY += sheet.height;
        onProgress(pageNumber, doc.numPages);
      } finally {
        page.cleanup();
      }
    }
    const blob = await canvasToBlob(tall, format);
    tall.width = 0;
    tall.height = 0;
    if (!blob) {
      return { ok: false, code: 'FAILED', message: 'The browser could not encode the tall image. Try a lower width or fewer pages.' };
    }
    return { ok: true, blob, pages: doc.numPages, width: plan.plan.canvasWidth, height: plan.plan.canvasHeight };
  } finally {
    await loading.destroy();
  }
}

export type { LongImagePlan };
