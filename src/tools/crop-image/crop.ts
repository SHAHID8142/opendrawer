// SPDX-License-Identifier: AGPL-3.0-or-later
// Browser crop: decode once, draw the selected source rectangle into a canvas, encode locally.

import { byteLimitMessage, pixelLimitMessage } from '../../lib/image-format';
import { decodeImageFile, type DecodedImage } from '../../lib/decode-image.ts';
import { clampRect, cropMime, type CropFormat, type CropRect } from './engine';

export interface CropOutcome {
  blob: Blob;
  width: number;
  height: number;
}

export type CropResult = { ok: true; outcome: CropOutcome } | { ok: false; message: string };

export async function cropImage(
  file: File,
  rect: CropRect,
  format: CropFormat,
): Promise<CropResult> {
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

    const area = clampRect(rect, decoded.width, decoded.height);
    canvas = window.document.createElement('canvas');
    canvas.width = area.width;
    canvas.height = area.height;
    const context = canvas.getContext('2d');
    if (!context) return { ok: false, message: 'This browser did not provide a drawing surface.' };
    if (format === 'jpeg') {
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(decoded.source, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas?.toBlob((value) => resolve(value), cropMime(format), format === 'png' ? undefined : 0.9),
    );
    if (blob === null) return { ok: false, message: 'This browser could not encode that format. Try PNG or JPEG.' };
    return { ok: true, outcome: { blob, width: area.width, height: area.height } };
  } catch {
    return { ok: false, message: 'The crop could not be made. Reload the page and try again.' };
  } finally {
    decoded?.close();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
