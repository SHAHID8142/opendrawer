// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves text placement maths, the Latin-only rule, and the engine's guards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import { addTextToPdf } from '../../src/tools/add-text/engine.ts';
import {
  MAX_TEXT_LENGTH,
  nonLatinSample,
  placeText,
} from '../../src/tools/add-text/placement.ts';

const BOX = { x: 0, y: 0, width: 595, height: 842 };
const MARGIN = 42.52; // 15 mm in points

test('corners and centre place a line inside the box', () => {
  const spot = placeText(BOX, 200, 18, MARGIN, 'bottom-right');
  assert.ok(Math.abs(spot.x - (595 - MARGIN - 200)) < 1e-9);
  assert.ok(Math.abs(spot.y - MARGIN) < 1e-9);
  assert.equal(spot.overflows, false);

  const centre = placeText(BOX, 200, 18, MARGIN, 'centre');
  assert.ok(Math.abs(centre.x - (595 - 200) / 2) < 1e-9);
  assert.ok(Math.abs(centre.y - (842 - 18) / 2) < 1e-9);
});

test('a line wider than the page is flagged as overflowing and clamped', () => {
  const spot = placeText(BOX, 900, 18, MARGIN, 'top-left');
  assert.equal(spot.overflows, true);
  assert.equal(spot.x, MARGIN);
});

test('non-Latin characters are named', () => {
  assert.deepEqual(nonLatinSample('héllo'), []);
  assert.deepEqual(nonLatinSample('naïve — ok'), ['—']);
  const sample = nonLatinSample('日本語テキスト');
  assert.equal(sample.length, 3);
});

test('places text on chosen pages of a real PDF', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  pdf.addPage([595, 842]);
  const result = await addTextToPdf(
    { name: 'a.pdf', bytes: await pdf.save() },
    { text: 'Draft copy', placement: 'top-right', sizePt: 18, marginMm: 15, pages: [1, 2] },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.placed, 2);
  assert.equal(result.overflowPages, 0);
});

test('rejects empty, oversize and non-Latin text before touching the file', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([100, 100]);
  const bytes = await pdf.save();
  const input = { name: 'a.pdf', bytes };
  const empty = await addTextToPdf(input, { text: '  ', placement: 'centre', sizePt: 18, marginMm: 15, pages: [1] });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'INVALID_TEXT');

  const oversize = await addTextToPdf(input, {
    text: 'x'.repeat(MAX_TEXT_LENGTH + 1),
    placement: 'centre',
    sizePt: 18,
    marginMm: 15,
    pages: [1],
  });
  assert.equal(oversize.ok, false);
  if (!oversize.ok) assert.equal(oversize.code, 'INVALID_TEXT');

  const nonLatin = await addTextToPdf(input, { text: '中文', placement: 'centre', sizePt: 18, marginMm: 15, pages: [1] });
  assert.equal(nonLatin.ok, false);
  if (!nonLatin.ok) assert.equal(nonLatin.code, 'INVALID_TEXT');
});

test('rejects pages outside the document', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([100, 100]);
  const result = await addTextToPdf(
    { name: 'a.pdf', bytes: await pdf.save() },
    { text: 'hi', placement: 'centre', sizePt: 18, marginMm: 15, pages: [5] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'PAGE_OUT_OF_RANGE');
});

test('refuses a file that is not a PDF', async () => {
  const result = await addTextToPdf(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { text: 'hi', placement: 'centre', sizePt: 18, marginMm: 15, pages: [1] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NOT_PDF');
});
