// SPDX-License-Identifier: AGPL-3.0-or-later
// Drawing is browser-only; the geometry it follows is unit-tested in engine.ts. The mark is drawn
// with a soft outline so it stays readable on both light and dark photographs.
import { anchorPosition, fontSizeFor, tilePositions, type WatermarkSettings } from './engine';

export interface PaintOptions {
  image: CanvasImageSource;
  width: number;
  height: number;
  settings: WatermarkSettings;
  /** Drain the watermark onto white for JPEG, which has no alpha channel. */
  flatten: boolean;
}

export function paintWatermark(options: PaintOptions): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const context = canvas.getContext('2d');
  if (!context) return null;

  if (options.flatten) {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(options.image, 0, 0);

  const size = fontSizeFor(options.width, options.height, options.settings.scale);
  context.font = `600 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  context.textBaseline = 'top';
  context.globalAlpha = options.settings.opacity;
  const measured = context.measureText(options.settings.text);
  const box = { width: Math.ceil(measured.width), height: Math.ceil(size * 1.3) };

  if (options.settings.tiled) {
    for (const position of tilePositions({ width: options.width, height: options.height }, box)) {
      drawMark(context, options.settings.text, position.x, position.y, size);
    }
  } else {
    const position = anchorPosition(options.settings.anchor, { width: options.width, height: options.height }, box, options.settings.margin);
    drawMark(context, options.settings.text, position.x, position.y, size);
  }

  context.globalAlpha = 1;
  return canvas;
}

function drawMark(context: CanvasRenderingContext2D, text: string, x: number, y: number, size: number): void {
  context.lineWidth = Math.max(2, size * 0.06);
  context.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  context.strokeText(text, x, y);
  context.fillStyle = '#ffffff';
  context.fillText(text, x, y);
}
