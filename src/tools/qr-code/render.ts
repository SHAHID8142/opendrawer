// SPDX-License-Identifier: AGPL-3.0-or-later
// Drawing a QR matrix in the style the user picked. The SVG path is generated here; the
// canvas painter uses the same geometry, so the two always agree.

import { QR_INK, QR_PAPER } from './ink.ts';

export type ModuleShape = 'square' | 'rounded' | 'dots';

export interface QrStyle {
  shape: ModuleShape;
  /** Any CSS colour, including #rrggbb. */
  foreground: string;
  background: string;
  /** Quiet zone in modules; 4 is the spec minimum and the default. */
  margin: number;
}

export const DEFAULT_STYLE: QrStyle = { shape: 'square', foreground: QR_INK, background: QR_PAPER, margin: 4 };

/** Side length in modules, including the quiet zone. */
export function canvasModules(size: number, style: QrStyle): number {
  return size + style.margin * 2;
}

/** SVG markup for the whole code, sized in user units so it scales without blur. */
export function qrSvg(modules: boolean[][], size: number, style: QrStyle): string {
  const total = canvasModules(size, style);
  const shapes: string[] = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!modules[row]?.[col]) continue;
      const x = col + style.margin;
      const y = row + style.margin;
      if (style.shape === 'dots') shapes.push(`<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.5"/>`);
      else if (style.shape === 'rounded') shapes.push(`<rect x="${x + 0.06}" y="${y + 0.06}" width="0.88" height="0.88" rx="0.3"/>`);
      else shapes.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${total * 8}" height="${total * 8}" shape-rendering="${style.shape === 'square' ? 'crispEdges' : 'geometricPrecision'}"><rect width="${total}" height="${total}" fill="${style.background}"/><g fill="${style.foreground}">${shapes.join('')}</g></svg>`;
}

/** A 2D context is all the painter needs, which keeps it testable and worker-friendly. */
export interface Painter {
  fillStyle: unknown;
  fillRect: (x: number, y: number, width: number, height: number) => void;
  beginPath: () => void;
  arc: (x: number, y: number, radius: number, start: number, end: number) => void;
  fill: () => void;
  roundRect?: (x: number, y: number, width: number, height: number, radii: number | number[]) => void;
}

/** Paints the code onto a canvas context. `scale` is the pixel size of one module. */
export function paintModules(painter: Painter, modules: boolean[][], size: number, style: QrStyle, scale: number): void {
  const total = canvasModules(size, style);
  painter.fillStyle = style.background;
  painter.fillRect(0, 0, total * scale, total * scale);
  painter.fillStyle = style.foreground;
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!modules[row]?.[col]) continue;
      const x = (col + style.margin) * scale;
      const y = (row + style.margin) * scale;
      if (style.shape === 'square') {
        painter.fillRect(x, y, scale, scale);
      } else if (style.shape === 'rounded' && painter.roundRect) {
        painter.beginPath();
        painter.roundRect(x + scale * 0.06, y + scale * 0.06, scale * 0.88, scale * 0.88, [scale * 0.3]);
        painter.fill();
      } else if (style.shape === 'dots') {
        painter.beginPath();
        painter.arc(x + scale / 2, y + scale / 2, scale / 2, 0, Math.PI * 2);
        painter.fill();
      } else {
        painter.fillRect(x, y, scale, scale);
      }
    }
  }
}

/** Fraction of the code a logo may cover before the code stops being reliable. */
export function logoLimit(level: 'L' | 'M' | 'Q' | 'H'): number {
  return { L: 0.07, M: 0.15, Q: 0.25, H: 0.3 }[level];
}

/** Warnings shown beside the preview when a style choice risks scannability. */
export function styleWarnings(style: QrStyle, logoRatio: number, level: 'L' | 'M' | 'Q' | 'H'): string[] {
  const warnings: string[] = [];
  if (style.margin < 4) warnings.push('A quiet zone narrower than four modules makes some scanners fail. Four is the minimum in the standard.');
  if (contrast(style.foreground, style.background) < 3) warnings.push('The dark and light colours are too close in contrast. Use a darker foreground or a lighter background.');
  if (logoRatio > logoLimit(level)) {
    warnings.push(`A logo that covers ${Math.round(logoRatio * 100)}% of the code is past what level ${level} repairs. Raise the error correction or shrink the logo.`);
  }
  return warnings;
}

/** WCAG-style contrast ratio, enough to catch "grey on white" mistakes. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

function luminance(color: string): number {
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!hex) return 0;
  const value = hex[1]!.length === 3 ? hex[1]!.split('').map((c) => c + c).join('') : hex[1]!;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}
