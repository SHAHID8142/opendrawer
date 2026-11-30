// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads a picture into a small pixel buffer for the palette extractor. Browser-only: it needs canvas.

const MAX_EDGE = 320;

export type Sample = { pixels: Uint8ClampedArray; width: number; height: number };

/**
 * Draws the decoded image into a canvas no larger than 320 px on its long edge. Sampling a
 * thumbnail is both faster and more honest than counting every pixel of a 12 megapixel photo.
 */
export function samplePixels(image: CanvasImageSource, width: number, height: number): Sample {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot read the picture into a canvas.');
  // A transparent background would blend into black; white matches how the picture is usually shown.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, targetWidth, targetHeight);
  context.drawImage(image, 0, 0, targetWidth, targetHeight);
  const data = context.getImageData(0, 0, targetWidth, targetHeight);
  canvas.width = 0;
  canvas.height = 0;
  return { pixels: data.data, width: targetWidth, height: targetHeight };
}
