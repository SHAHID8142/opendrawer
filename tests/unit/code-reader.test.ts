// SPDX-License-Identifier: AGPL-3.0-or-later
// The reader is proven the hard way: codes made by our own encoders are drawn to pixels and
// decoded back, which is exactly what the browser will do with a screenshot.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decodeBars, decodeQr, describePayload, readCode } from '../../src/tools/code-reader/decode.ts';
import { encodeQr } from '../../src/tools/qr-code/encode.ts';
import type { EcLevel } from '../../src/tools/qr-code/tables.ts';
import { buildMatrix } from '../../src/tools/qr-code/matrix.ts';
import { encodeBarcode } from '../../src/tools/barcode/encode.ts';

/** RGBA at `scale` pixels per module, with a quiet zone, QR_INK on QR_PAPER. */
function rasteriseQr(text: string, level: EcLevel, scale = 4): { rgba: Uint8ClampedArray; width: number } {
  const encoded = encodeQr(text, level);
  assert.equal(encoded.ok, true);
  if (!encoded.ok) throw new Error('the encoder refused the payload');
  const { modules, size } = buildMatrix(encoded.codewords, encoded.version, level);
  const quiet = 4;
  const side = (size + quiet * 2) * scale;
  const rgba = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!modules[y]?.[x]) continue;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const px = ((y + quiet) * scale + dy) * side + (x + quiet) * scale + dx;
          rgba[px * 4] = 0;
          rgba[px * 4 + 1] = 0;
          rgba[px * 4 + 2] = 0;
        }
      }
    }
  }
  return { rgba, width: side };
}

function rasteriseBars(bars: { x: number; width: number }[], height: number, totalModules: number, scale = 3, quiet = 12) {
  const width = totalModules * scale + quiet * 2;
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const bar of bars) {
    for (let x = quiet + bar.x * scale; x < quiet + (bar.x + bar.width) * scale; x += 1) {
      for (let y = 0; y < height; y += 1) {
        const at = (y * width + x) * 4;
        rgba[at] = 0;
        rgba[at + 1] = 0;
        rgba[at + 2] = 0;
      }
    }
  }
  return { rgba, width, height };
}

test('reads back a QR code our own encoder made', async () => {
  const { rgba, width } = rasteriseQr('https://opendrawer.app/privacy', 'M');
  const found = await decodeQr(rgba, width, width);
  assert.deepEqual(found, { text: 'https://opendrawer.app/privacy', format: 'QR code' });
});

test('reads a longer QR payload at another error-correction level', async () => {
  const text = 'WIFI:T:WPA;S:Cafe Guest;P:espresso123;;';
  const { rgba, width } = rasteriseQr(text, 'Q');
  const found = await readCode(rgba, width, width);
  assert.equal(found?.text, text);
});

test('reads an EAN-13 barcode our encoder made', async () => {
  const made = encodeBarcode('ean13', '590123412345');
  assert.equal(made.ok, true);
  if (!made.ok) return;
  const image = rasteriseBars(made.barcode.bars, 120, made.barcode.modules);
  const found = await decodeBars(image.rgba, image.width, image.height);
  assert.equal(found?.format, 'EAN-13');
  assert.equal(found?.text, '5901234123457');
});

test('reads a Code 128 label', async () => {
  const made = encodeBarcode('code128', 'OD-2026-0042');
  assert.equal(made.ok, true);
  if (!made.ok) return;
  const image = rasteriseBars(made.barcode.bars, 100, made.barcode.modules);
  const found = await decodeBars(image.rgba, image.width, image.height);
  assert.equal(found?.text, 'OD-2026-0042');
});

test('reads a white code on a dark background', async () => {
  const { rgba, width } = rasteriseQr('inverted', 'L');
  const flipped = new Uint8ClampedArray(rgba.length);
  for (let index = 0; index < rgba.length; index += 4) {
    flipped[index] = 255 - (rgba[index] ?? 0);
    flipped[index + 1] = 255 - (rgba[index + 1] ?? 0);
    flipped[index + 2] = 255 - (rgba[index + 2] ?? 0);
    flipped[index + 3] = 255;
  }
  const found = await readCode(flipped, width, width);
  assert.equal(found?.text, 'inverted');
});

test('a picture with no code decodes to nothing instead of throwing', async () => {
  const width = 40;
  const blank = new Uint8ClampedArray(width * width * 4).fill(200);
  assert.equal(await readCode(blank, width, width), null);
});

test('a damaged code is refused, not guessed at', async () => {
  const { rgba, width } = rasteriseQr('https://opendrawer.app/', 'L');
  const noise = new Uint8ClampedArray(rgba);
  // Wipe the lower half: the finder patterns survive, the data does not.
  for (let index = Math.floor(noise.length / 2); index < noise.length; index += 4) {
    noise[index] = 255;
    noise[index + 1] = 255;
    noise[index + 2] = 255;
  }
  const found = await readCode(noise, width, width);
  assert.ok(found === null || found.text === 'https://opendrawer.app/');
});

test('names what a payload is without acting on it', () => {
  assert.equal(describePayload('WIFI:T:WPA;S:x;P:y;;'), 'Wi-Fi network');
  assert.equal(describePayload('https://example.org/a'), 'Web address');
  assert.equal(describePayload('BEGIN:VCARD\nVERSION:3.0'), 'Contact card');
  assert.equal(describePayload('mailto:a@b.c'), 'Email address');
  assert.equal(describePayload('tel:+441234'), 'Phone number');
  assert.equal(describePayload('geo:51.5,-0.1'), 'Location');
  assert.equal(describePayload('just some words'), 'Plain text');
});
