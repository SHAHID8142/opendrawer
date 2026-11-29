// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the QR encoder the only way that counts: a real decoder reads the matrix back.
// jsQR is a dev-only Apache-2.0 decoder; nothing of it ships to the browser.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';

import { encodeQr } from '../../src/tools/qr-code/encode.ts';
import { buildMatrix } from '../../src/tools/qr-code/matrix.ts';
import { chooseVersion } from '../../src/tools/qr-code/encode.ts';
import type { EcLevel } from '../../src/tools/qr-code/tables.ts';

const LEVELS: EcLevel[] = ['L', 'M', 'Q', 'H'];

/** Renders a matrix to RGBA at 4× with the standard four-module quiet zone. */
function toRgba(modules: boolean[][], size: number, scale = 4): { data: Uint8ClampedArray; width: number; height: number } {
  const quiet = 4;
  const width = (size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!modules[row]![col]) continue;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const x = (col + quiet) * scale + dx;
          const y = (row + quiet) * scale + dy;
          const index = (y * width + x) * 4;
          data[index] = 0;
          data[index + 1] = 0;
          data[index + 2] = 0;
        }
      }
    }
  }
  return { data, width, height: width };
}

function decode(text: string, level: EcLevel): string | null {
  const encoded = encodeQr(text, level);
  assert.equal(encoded.ok, true, `encoding failed for ${text}`);
  if (!encoded.ok) return null;
  const { size, modules } = buildMatrix(encoded.codewords, encoded.version, level);
  const image = toRgba(modules, size);
  const result = jsQR(image.data, image.width, image.height);
  return result?.data ?? null;
}

test('a short URL decodes at every correction level', () => {
  for (const level of LEVELS) {
    assert.equal(decode('https://opendrawer.app/', level), 'https://opendrawer.app/', `level ${level}`);
  }
});

test('longer text pushes the encoder to a larger version and still decodes', () => {
  // 90 characters: long enough for version 7 and up, short enough for level H in 10.
  const text = 'The quick brown fox jumps over the lazy dog. '.repeat(2).trim();
  for (const level of LEVELS) {
    assert.equal(decode(text, level), text, `level ${level}`);
  }
});

test('non-Latin text survives as UTF-8', () => {
  const text = 'নমস্কার — مرحبا — こんにちは';
  assert.equal(decode(text, 'M'), text);
});

test('version choice grows with the payload', () => {
  const small = chooseVersion(10, 'M');
  const larger = chooseVersion(120, 'M');
  assert.ok(small !== null && larger !== null && larger > small);
});

test('text that cannot fit is refused with a readable message', () => {
  const outcome = encodeQr('x'.repeat(400), 'H');
  assert.equal(outcome.ok, false);
  if (outcome.ok) return;
  assert.match(outcome.message, /Shorten the text|holds about/);
});

test('an empty string is refused', () => {
  assert.equal(encodeQr('', 'M').ok, false);
});
