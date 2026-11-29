// SPDX-License-Identifier: AGPL-3.0-or-later
// Drawing 1D barcodes: bars, optional human-readable text, and the quiet zone that keeps
// scanners honest. The SVG and the canvas painter share one geometry.

import { QR_INK, QR_PAPER } from '../qr-code/ink.ts';
import type { Barcode } from './encode.ts';

export interface BarcodeStyle {
  /** Pixels per narrow module. */
  barWidth: number;
  /** Bar height in pixels. */
  height: number;
  /** Print the value under the bars. */
  showText: boolean;
  foreground: string;
  background: string;
  /** Quiet zone in pixels. */
  margin: number;
}

export const DEFAULT_BARCODE_STYLE: BarcodeStyle = {
  barWidth: 3,
  height: 90,
  showText: true,
  foreground: QR_INK,
  background: QR_PAPER,
  margin: 12,
};

export function svgSize(barcode: Barcode, style: BarcodeStyle): { width: number; height: number } {
  return {
    width: barcode.modules * style.barWidth + style.margin * 2,
    height: style.height + style.margin * 2 + (style.showText ? 22 : 0),
  };
}

export function barcodeSvg(barcode: Barcode, style: BarcodeStyle): string {
  const { width, height } = svgSize(barcode, style);
  const bars = barcode.bars
    .map(
      (bar) =>
        `<rect x="${style.margin + bar.x * style.barWidth}" y="${style.margin}" width="${bar.width * style.barWidth}" height="${style.height}"/>`,
    )
    .join('');
  const label = style.showText
    ? `<text x="${width / 2}" y="${style.margin + style.height + 17}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15" fill="${style.foreground}" letter-spacing="2">${escapeXml(barcode.text)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${style.background}"/><g fill="${style.foreground}">${bars}</g>${label}</svg>`;
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export interface BarPainter {
  fillStyle: unknown;
  fillRect: (x: number, y: number, width: number, height: number) => void;
  fillText?: (text: string, x: number, y: number) => void;
  font?: string;
  textAlign?: string;
  textBaseline?: string;
}

/** Paints the barcode at a pixel scale; the visible canvas and the export use the same call. */
export function paintBarcode(painter: BarPainter, barcode: Barcode, style: BarcodeStyle): void {
  const { width, height } = svgSize(barcode, style);
  painter.fillStyle = style.background;
  painter.fillRect(0, 0, width, height);
  painter.fillStyle = style.foreground;
  for (const bar of barcode.bars) {
    painter.fillRect(style.margin + bar.x * style.barWidth, style.margin, bar.width * style.barWidth, style.height);
  }
  if (style.showText && painter.fillText) {
    painter.font = '15px ui-monospace, SFMono-Regular, Menlo, monospace';
    painter.textAlign = 'center';
    painter.textBaseline = 'alphabetic';
    painter.fillText(barcode.text, width / 2, style.margin + style.height + 17);
  }
}

/** Code 39 is the one format with an optional check character, so the UI needs to know. */
export function supportsChecksum(format: string): boolean {
  return format === 'code39';
}
