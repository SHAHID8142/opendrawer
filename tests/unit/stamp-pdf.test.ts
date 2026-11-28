// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves stamp-pdf: presets validate, custom words hit the length/Latin rules, guards fire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import { addStampToPdf, MAX_WORD_LENGTH, STAMP_PRESETS } from '../../src/tools/stamp-pdf/engine.ts';

async function onePage(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  return pdf.save();
}

test('preset words are short and Latin-safe by construction', () => {
  for (const preset of STAMP_PRESETS) {
    assert.ok(preset.length <= MAX_WORD_LENGTH, `${preset} must fit the limit`);
    assert.ok(/^[A-Z]+$/.test(preset), `${preset} must be plain capitals`);
  }
});

test('stamps a preset word on chosen pages', async () => {
  const result = await addStampToPdf(
    { name: 'a.pdf', bytes: await onePage() },
    { word: 'PAID', placement: 'centre', sizePt: 48, marginMm: 15, pages: [1] },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.placed, 1);
  assert.equal(result.overflowPages, 0);
});

test('rejects an over-long custom word', async () => {
  const result = await addStampToPdf(
    { name: 'a.pdf', bytes: await onePage() },
    { word: 'x'.repeat(MAX_WORD_LENGTH + 1), placement: 'centre', sizePt: 48, marginMm: 15, pages: [1] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'INVALID_TEXT');
});

test('rejects a page outside the document', async () => {
  const result = await addStampToPdf(
    { name: 'a.pdf', bytes: await onePage() },
    { word: 'PAID', placement: 'centre', sizePt: 48, marginMm: 15, pages: [4] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'PAGE_OUT_OF_RANGE');
});

test('refuses a file that is not a PDF', async () => {
  const result = await addStampToPdf(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { word: 'PAID', placement: 'centre', sizePt: 48, marginMm: 15, pages: [1] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NOT_PDF');
});
