// SPDX-License-Identifier: AGPL-3.0-or-later
// Browser cleanup for scanned photos: rotation, grayscale and contrast on a canvas, then
// one JPEG per page into a PDF. No perspective correction and no deskew — the UI says so.

import { bytesToBlob } from '../../lib/blob.ts';

export interface ScanImage {
  name: string;
  bytes: Uint8Array;
}

export interface ScanOptions {
  rotation: 0 | 90 | 180 | 270;
  grayscale: boolean;
  /** 1.0–2.0; 1.0 leaves contrast untouched. */
  contrast: number;
}

export type ScanErrorCode =
  | 'EMPTY'
  | 'TOO_MANY_IMAGES'
  | 'TOO_LARGE'
  | 'FAILED';

export type ScanResult =
  | { ok: true; bytes: Uint8Array; pages: number }
  | { ok: false; code: ScanErrorCode; message: string };

export const MAX_SCAN_IMAGES = 50;
export const MAX_SCAN_BYTES = 25 * 1024 * 1024;
export const MIN_CONTRAST = 1;
export const MAX_CONTRAST = 2;

/** Quarter turns swap width and height; half turns do not. */
export function rotatedSize(width: number, height: number, rotation: 0 | 90 | 180 | 270): { width: number; height: number } {
  return rotation === 90 || rotation === 270
    ? { width: height, height: width }
    : { width, height };
}

/** The CSS filter string for the chosen cleanup; supported everywhere this targets. */
export function canvasFilterStyle(grayscale: boolean, contrast: number): string {
  const parts: string[] = [];
  if (grayscale) parts.push('grayscale(1)');
  if (contrast > 1) parts.push(`contrast(${contrast})`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function failure(code: ScanErrorCode, message: string): ScanResult {
  return { ok: false, code, message };
}

export async function buildScanPdf(
  images: ScanImage[],
  options: ScanOptions,
  onProgress: (done: number, total: number) => void,
): Promise<ScanResult> {
  // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file is chosen.
  const { PDFDocument } = await import('pdf-lib');
  if (images.length === 0) {
    return failure('EMPTY', 'Choose at least one photo of a page.');
  }
  if (images.length > MAX_SCAN_IMAGES) {
    return failure('TOO_MANY_IMAGES', `That is ${images.length} photos. The limit is ${MAX_SCAN_IMAGES} per run.`);
  }
  const contrast = Math.min(Math.max(options.contrast, MIN_CONTRAST), MAX_CONTRAST);
  const pdf = await PDFDocument.create();

  for (const [index, image] of images.entries()) {
    if (image.bytes.length > MAX_SCAN_BYTES) {
      return failure('TOO_LARGE', `"${image.name}" is larger than 25 MB. Resize it first.`);
    }
    let bitmap;
    try {
      bitmap = await createImageBitmap(bytesToBlob(image.bytes, 'image/*'));
    } catch {
      return failure('TOO_LARGE', `"${image.name}" could not be decoded. Is it a photo?`);
    }
    try {
      const size = rotatedSize(bitmap.width, bitmap.height, options.rotation);
      const sheet = document.createElement('canvas');
      sheet.width = size.width;
      sheet.height = size.height;
      const context = sheet.getContext('2d');
      if (!context) return failure('FAILED', 'This browser did not provide a drawing surface.');
      context.fillStyle = 'white';
      context.fillRect(0, 0, sheet.width, sheet.height);
      const filter = canvasFilterStyle(options.grayscale, contrast);
      if (filter !== 'none') context.filter = filter;
      context.translate(sheet.width / 2, sheet.height / 2);
      context.rotate((options.rotation * Math.PI) / 180);
      context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.filter = 'none';

      const jpeg = await new Promise<Blob | null>((resolve) =>
        sheet.toBlob((value) => resolve(value), 'image/jpeg', 0.9),
      );
      if (jpeg === null) return failure('FAILED', 'This browser could not encode a page. Try a smaller photo.');
      const embedded = await pdf.embedJpg(new Uint8Array(await jpeg.arrayBuffer()));
      const page = pdf.addPage([sheet.width, sheet.height]);
      page.drawImage(embedded, { x: 0, y: 0, width: sheet.width, height: sheet.height });
      onProgress(index + 1, images.length);
    } finally {
      bitmap.close();
    }
  }

  try {
    return { ok: true, bytes: await pdf.save(), pages: images.length };
  } catch {
    return failure('FAILED', 'The PDF could not be written. Try fewer photos.');
  }
}
