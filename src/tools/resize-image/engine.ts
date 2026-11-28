// SPDX-License-Identifier: AGPL-3.0-or-later
// Browser resizing with canvas. No pixels leave the tab.

import { byteLimitMessage, pixelLimitMessage } from '../../lib/image-format';
import { decodeImageFile, type DecodedImage } from '../../lib/decode-image';
import { computeTargetSize, resizeMime, type ResizeFormat, type ResizeMode } from './resize.ts';

export interface ResizeOutcome {
  blob: Blob;
  width: number;
  height: number;
}

export type ResizeResult = { ok: true; outcome: ResizeOutcome } | { ok: false; message: string };

export async function resizeImage(
  file: File,
  mode: ResizeMode,
  format: ResizeFormat,
): Promise<ResizeResult> {
  const tooBig = byteLimitMessage(file.size);
  if (tooBig !== null) return { ok: false, message: tooBig };
  let decoded: DecodedImage | null = null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    decoded = await decodeImageFile(file);
    if (!decoded) {
      return { ok: false, message: 'The image could not be decoded. Re-export it as PNG or JPEG and try again.' };
    }
    const pixels = pixelLimitMessage(decoded.width, decoded.height);
    if (pixels !== null) return { ok: false, message: pixels };

    const target = computeTargetSize(decoded.width, decoded.height, mode);
    if (!target.ok) return { ok: false, message: target.message };

    canvas = window.document.createElement('canvas');
    canvas.width = target.size.width;
    canvas.height = target.size.height;
    const context = canvas.getContext('2d');
    if (!context) return { ok: false, message: 'This browser did not provide a drawing surface.' };
    if (format === 'jpeg') {
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.imageSmoothingEnabled = true;
    context.drawImage(
      decoded.source,
      0,
      0,
      decoded.width,
      decoded.height,
      0,
      0,
      target.size.width,
      target.size.height,
    );

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas?.toBlob((value) => resolve(value), resizeMime(format), format === 'png' ? undefined : 0.9),
    );
    if (blob === null) return { ok: false, message: 'This browser could not encode that format. Try PNG or JPEG.' };
    return { ok: true, outcome: { blob, width: target.size.width, height: target.size.height } };
  } catch {
    return { ok: false, message: 'The image could not be resized. Reload the page and try again.' };
  } finally {
    if (decoded) decoded.close();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
