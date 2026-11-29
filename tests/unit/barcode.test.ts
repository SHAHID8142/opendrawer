// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves every 1D encoder by decoding it with ZXing, the reference reader. ZXing is a
// dev-only Apache-2.0 dependency; none of it ships to the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BinaryBitmap, BarcodeFormat as ZxFormat, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from '@zxing/library';

import {
  encodeBarcode,
  encodeCodabar,
  encodeCode128,
  encodeCode39,
  encodeEan8,
  encodeEan13,
  encodeItf14,
  encodeUpcA,
  mod10CheckDigit,
  type Barcode,
  type BarcodeFormat,
} from '../../src/tools/barcode/encode.ts';

/**
 * Renders bars to a greyscale bitmap with a white quiet zone on both sides.
 * RGBLuminanceSource takes one byte per pixel (plain luminance), not RGBA.
 */
function raster(barcode: Barcode, scale = 3, height = 80, quiet = 12): { data: Uint8ClampedArray; width: number; height: number } {
  const width = barcode.modules * scale + quiet * 2;
  const data = new Uint8ClampedArray(width * height).fill(255);
  for (const bar of barcode.bars) {
    for (let x = 0; x < bar.width * scale; x += 1) {
      for (let y = 0; y < height; y += 1) {
        data[y * width + quiet + bar.x * scale + x] = 0;
      }
    }
  }
  return { data, width, height };
}

const READ_FORMATS: Record<string, number> = {
  code128: ZxFormat.CODE_128,
  code39: ZxFormat.CODE_39,
  ean13: ZxFormat.EAN_13,
  ean8: ZxFormat.EAN_8,
  upca: ZxFormat.UPC_A,
  itf14: ZxFormat.ITF,
  codabar: ZxFormat.CODABAR,
};

function decode(barcode: Barcode): { text: string; format: number } {
  const { data, width, height } = raster(barcode);
  const source = new RGBLuminanceSource(data, width, height);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  const hints = new Map<number, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [READ_FORMATS[barcode.format]]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const result = new MultiFormatReader().decode(bitmap, hints);
  return { text: result.getText(), format: result.getBarcodeFormat() };
}

test('Code 128 round-trips text, digits and mixed values', () => {
  for (const value of ['Hello 128', 'A-1234', '0123456789012345', 'Order #42 / v2.1']) {
    const outcome = encodeCode128(value);
    assert.equal(outcome.ok, true, value);
    if (!outcome.ok) return;
    assert.equal(decode(outcome.barcode).text, value);
  }
});

test('Code 128 refuses characters it cannot carry', () => {
  const outcome = encodeCode128('café');
  assert.equal(outcome.ok, false);
  if (!outcome.ok) assert.match(outcome.message, /printable ASCII|QR/);
});

test('Code 39 round-trips upper case and its own symbols', () => {
  const outcome = encodeCode39('CODE39-OK $/+%.');
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(decode(outcome.barcode).text, 'CODE39-OK $/+%.'.toUpperCase());
});

test('Code 39 with a check character decodes without it', () => {
  const outcome = encodeCode39('ABC123', true);
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(outcome.barcode.text, 'ABC123$', 'the check character is written into the bars');
  // With the hint set, the reader verifies the check character and returns the value only.
  const hints = new Map<number, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [ZxFormat.CODE_39]);
  hints.set(DecodeHintType.ASSUME_CODE_39_CHECK_DIGIT, true);
  const { data, width, height } = raster(outcome.barcode);
  const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(data, width, height)));
  assert.equal(new MultiFormatReader().decode(bitmap, hints).getText(), 'ABC123');
});

test('EAN-13 with a calculated check digit decodes to all 13 digits', () => {
  const outcome = encodeEan13('590123412345');
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(outcome.barcode.text.length, 13);
  assert.equal(decode(outcome.barcode).text, outcome.barcode.text);
});

test('EAN-13 rejects a wrong check digit instead of printing a broken code', () => {
  const outcome = encodeEan13('5901234123458');
  assert.equal(outcome.ok, false);
  if (!outcome.ok) assert.match(outcome.message, /check digit/);
});

test('EAN-8 round-trips seven digits plus its check digit', () => {
  const outcome = encodeEan8('9638507');
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(outcome.barcode.text, '96385074');
  assert.equal(decode(outcome.barcode).text, '96385074');
});

test('UPC-A round-trips eleven digits plus its check digit', () => {
  const outcome = encodeUpcA('03600029145');
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(outcome.barcode.text, '036000291452');
  assert.equal(decode(outcome.barcode).text, '036000291452');
});

test('ITF-14 round-trips a carton number', () => {
  const outcome = encodeItf14('1540014128876');
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(outcome.barcode.text.length, 14);
  assert.equal(decode(outcome.barcode).text, outcome.barcode.text);
});

test('Codabar round-trips and adds the start and stop letters', () => {
  const outcome = encodeCodabar('1234-56');
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(outcome.barcode.text, 'A1234-56B');
  assert.equal(decode(outcome.barcode).text, 'A1234-56B');
});

test('the check-digit arithmetic matches the published examples', () => {
  // EAN-13 590123412345 → 7, UPC-A 03600029145 → 2, EAN-8 9638507 → 4.
  assert.equal(mod10CheckDigit('590123412345'), 7);
  assert.equal(mod10CheckDigit('03600029145'), 2);
  assert.equal(mod10CheckDigit('9638507'), 4);
  assert.equal(mod10CheckDigit('1540014128876'), 3);
});

test('every format reports a readable bar geometry', () => {
  const values: Record<string, string> = {
    code128: '123456',
    code39: '123456',
    ean13: '590123412345',
    ean8: '9638507',
    upca: '03600029145',
    itf14: '1540014128876',
    codabar: '123456',
  };
  for (const [format, value] of Object.entries(values)) {
    const outcome = encodeBarcode(format as BarcodeFormat, value);
    assert.equal(outcome.ok, true, format);
    if (!outcome.ok) return;
    const last = outcome.barcode.bars.at(-1);
    assert.ok(outcome.barcode.bars.length > 10, `${format} bars`);
    assert.ok((last?.x ?? 0) + (last?.width ?? 0) <= outcome.barcode.modules, `${format} bars stay inside the module width`);
  }
});
