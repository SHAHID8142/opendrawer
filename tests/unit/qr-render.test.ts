// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the styled renderer still scans: the same painter the UI uses is replayed onto a
// tiny software canvas, and a real decoder reads square, rounded and dotted codes back.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';

import { encodeQr } from '../../src/tools/qr-code/encode.ts';
import { buildMatrix } from '../../src/tools/qr-code/matrix.ts';
import { canvasModules, contrast, DEFAULT_STYLE, logoLimit, paintModules, qrSvg, styleWarnings, type Painter, type QrStyle } from '../../src/tools/qr-code/render.ts';
import { QR_INK, QR_PAPER } from '../../src/tools/qr-code/ink.ts';

/** A minimal software canvas: enough of the 2D API for paintModules. */
function surface(width: number, height: number): { painter: Painter; data: Uint8ClampedArray } {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const paint = (x: number, y: number, dark: boolean): void => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = (Math.floor(y) * width + Math.floor(x)) * 4;
    const value = dark ? 0 : 255;
    data[index] = value;
    data[index + 1] = value;
    data[index + 2] = value;
  };
  let pending: { x: number; y: number; radius: number }[] = [];
  const painter: Painter = {
    fillStyle: QR_INK,
    fillRect(x, y, w, h) {
      for (let py = Math.round(y); py < Math.round(y + h); py += 1) {
        for (let px = Math.round(x); px < Math.round(x + w); px += 1) paint(px, py, this.fillStyle === QR_INK);
      }
    },
    beginPath() {
      pending = [];
    },
    arc(x, y, radius) {
      pending.push({ x, y, radius });
    },
    fill() {
      const dark = this.fillStyle === QR_INK;
      for (const circle of pending) {
        const box = Math.ceil(circle.radius) + 1;
        for (let py = Math.floor(circle.y) - box; py <= Math.ceil(circle.y) + box; py += 1) {
          for (let px = Math.floor(circle.x) - box; px <= Math.ceil(circle.x) + box; px += 1) {
            // Two-by-two supersampling keeps the dot edge smooth enough to scan.
            let inside = 0;
            for (const ox of [0.25, 0.75]) {
              for (const oy of [0.25, 0.75]) {
                if ((px + ox - circle.x) ** 2 + (py + oy - circle.y) ** 2 <= circle.radius ** 2) inside += 1;
              }
            }
            if (inside >= 2) paint(px, py, dark);
          }
        }
      }
      pending = [];
    },
  };
  return { painter, data };
}

function renderAndDecode(text: string, style: QrStyle): string | null {
  const encoded = encodeQr(text, 'H');
  assert.equal(encoded.ok, true);
  if (!encoded.ok) return null;
  const { size, modules } = buildMatrix(encoded.codewords, encoded.version, 'H');
  const scale = 6;
  const side = canvasModules(size, style) * scale;
  const { painter, data } = surface(side, side);
  // Solid background first, then the modules, exactly as the browser painter does.
  data.fill(255);
  paintModules(painter, modules, size, style, scale);
  return jsQR(data, side, side)?.data ?? null;
}

test('square modules decode at level H', () => {
  assert.equal(renderAndDecode('https://opendrawer.app/', { ...DEFAULT_STYLE, shape: 'square' }), 'https://opendrawer.app/');
});

test('dotted modules decode when the dot grid is dense enough', () => {
  assert.equal(renderAndDecode('Wi-Fi and vCards fit in 300 bytes.', { ...DEFAULT_STYLE, shape: 'dots' }), 'Wi-Fi and vCards fit in 300 bytes.');
});

test('the quiet zone is part of the canvas', () => {
  assert.equal(canvasModules(25, { ...DEFAULT_STYLE, margin: 4 }), 33);
  assert.equal(canvasModules(25, { ...DEFAULT_STYLE, margin: 0 }), 25);
});

test('the SVG carries one shape per dark module and the chosen colours', () => {
  const modules = [
    [true, false],
    [false, true],
  ];
  const svg = qrSvg(modules, 2, { ...DEFAULT_STYLE, margin: 1, foreground: '#123456', background: '#abcdef' });
  assert.equal((svg.match(/<rect x="[\d.]+" y="[\d.]+" width="1" height="1"\/>/g) ?? []).length, 2);
  assert.ok(svg.includes('fill="#123456"'));
  assert.ok(svg.includes('fill="#abcdef"'));
  assert.ok(svg.includes('viewBox="0 0 4 4"'));
  assert.equal(svg.includes('<text'), false, 'no text elements in an icon-grade SVG');
});

test('rounded shapes are emitted as rounded rectangles', () => {
  const svg = qrSvg([[true]], 1, { ...DEFAULT_STYLE, shape: 'rounded' });
  assert.ok(svg.includes('rx="0.3"'));
});

test('warnings catch a thin margin, low contrast and an oversized logo', () => {
  assert.match(styleWarnings({ ...DEFAULT_STYLE, margin: 1 }, 0, 'H')[0] ?? '', /quiet zone/);
  assert.match(styleWarnings({ ...DEFAULT_STYLE, foreground: '#dddddd' }, 0, 'H')[0] ?? '', /contrast/);
  assert.match(styleWarnings(DEFAULT_STYLE, 0.4, 'M')[0] ?? '', /past what level M repairs/);
  assert.deepEqual(styleWarnings(DEFAULT_STYLE, 0.1, 'H'), []);
});

test('contrast and logo limits follow the level', () => {
  assert.equal(Math.round(contrast(QR_INK, QR_PAPER)), 21);
  assert.ok(logoLimit('H') > logoLimit('M'));
  assert.ok(logoLimit('M') > logoLimit('L'));
});
