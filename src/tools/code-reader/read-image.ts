// SPDX-License-Identifier: AGPL-3.0-or-later
// Turns a picture into RGBA for the decoder. The decode itself stays pure, so the tests can
// feed it pixels without a DOM.

import { decodeImageFile } from '../../lib/decode-image.ts';
import { readCode, type CodeRead } from './decode.ts';

export type ReadResult = { ok: true; found: CodeRead } | { ok: false; message: string };

export async function readCodeFromFile(file: File): Promise<ReadResult> {
  const decoded = await decodeImageFile(file);
  if (!decoded) {
    return { ok: false, message: 'That file could not be read as an image. Try a PNG or JPEG screenshot of the code.' };
  }

  const canvas = document.createElement('canvas');
  canvas.width = decoded.width;
  canvas.height = decoded.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    decoded.close();
    return { ok: false, message: 'This browser did not provide a drawing surface.' };
  }

  try {
    context.drawImage(decoded.source, 0, 0);
    const image = context.getImageData(0, 0, decoded.width, decoded.height);
    const found = await readCode(image.data, decoded.width, decoded.height);
    if (!found) {
      return {
        ok: false,
        message:
          'No code was found in that picture. Crop closer to the code, keep it straight, and make sure it fills more of the frame.',
      };
    }
    return { ok: true, found };
  } finally {
    decoded.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}
