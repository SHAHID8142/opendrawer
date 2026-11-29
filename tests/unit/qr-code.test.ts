// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the QR encoder the only way that counts: a real decoder reads the matrix back.
// jsQR is a dev-only Apache-2.0 decoder; nothing of it ships to the browser.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';

import { chooseMode, chooseVersion, encodeQr } from '../../src/tools/qr-code/encode.ts';
import { buildMatrix } from '../../src/tools/qr-code/matrix.ts';
import { dataCodewords, MAX_VERSION } from '../../src/tools/qr-code/tables.ts';
import type { EcLevel } from '../../src/tools/qr-code/tables.ts';

const LEVELS: EcLevel[] = ['L', 'M', 'Q', 'H'];

/** Renders a matrix to RGBA at `scale` with the standard four-module quiet zone. */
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
  assert.equal(encoded.ok, true, `encoding failed for ${text.slice(0, 40)}`);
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
  const text = 'The quick brown fox jumps over the lazy dog. '.repeat(2).trim();
  for (const level of LEVELS) assert.equal(decode(text, level), text, `level ${level}`);
});

test('non-Latin text survives as UTF-8', () => {
  const text = 'নমস্কার — مرحبا — こんにちは';
  assert.equal(decode(text, 'M'), text);
});

test('numeric and alphanumeric payloads pick their denser modes', () => {
  assert.equal(chooseMode('0123456789'), 'numeric');
  assert.equal(chooseMode('HELLO WORLD $123'), 'alphanumeric');
  assert.equal(chooseMode('hello'), 'byte');
  assert.equal(decode('0123456789012345678901234567890123456789', 'Q'), '0123456789012345678901234567890123456789');
  assert.equal(decode('HTTPS://OPENDRAWER.APP/TOOLS 42', 'M'), 'HTTPS://OPENDRAWER.APP/TOOLS 42');
});

test('a large payload uses a high version and still decodes', () => {
  const text = 'OpenDrawer builds browser tools. '.repeat(30).trim();
  const encoded = encodeQr(text, 'M');
  assert.equal(encoded.ok, true);
  if (!encoded.ok) return;
  assert.ok(encoded.version >= 20, `expected a high version, got ${encoded.version}`);
  assert.equal(decode(text, 'M'), text);
});

test('the densest mode fits more characters than byte mode would', () => {
  const digits = '7'.repeat(42);
  const encoded = encodeQr(digits, 'L');
  assert.equal(encoded.ok, true);
  if (!encoded.ok) return;
  assert.equal(encoded.mode, 'numeric');
  assert.ok(encoded.version <= 2, `numeric version ${encoded.version}`);
});

test('every version choice is the smallest that fits', () => {
  for (let length = 1; length < 200; length += 17) {
    const text = 'a'.repeat(length);
    const version = chooseVersion(text, 'M', 'byte', false);
    assert.ok(version !== null);
    if (version === null) return;
    if (version > 1) {
      const smaller = dataCodewords(version - 1, 'M') * 8;
      assert.ok(4 + 8 + length * 8 > smaller, `version ${version} was not needed for ${length} bytes`);
    }
  }
});

test('capacity at the largest version is reported honestly', () => {
  const max = dataCodewords(MAX_VERSION, 'L');
  const tooLong = 'x'.repeat(max + 20);
  const outcome = encodeQr(tooLong, 'L');
  assert.equal(outcome.ok, false);
  if (outcome.ok) return;
  assert.match(outcome.message, /too long|holds up to/);
});

test('an empty string is refused', () => {
  assert.equal(encodeQr('', 'M').ok, false);
});
