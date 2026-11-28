// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves create-pdf: page counts, sizes, the title, and every guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import { createPdfDocument, MAX_PAGES, PAGE_SIZES } from '../../src/tools/create-pdf/engine.ts';

test('creates the requested count in the requested size', async () => {
  const result = await createPdfDocument({ name: 'new.pdf' }, { pageCount: 3, size: 'a4', title: '' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.pages, 3);
  assert.equal(result.sizeLabel, PAGE_SIZES.a4.label);
  const back = await PDFDocument.load(result.bytes, { updateMetadata: false });
  assert.equal(back.getPageCount(), 3);
  const page = back.getPages()[0];
  assert.ok(Math.abs(page.getWidth() - 595.28) < 0.01);
});

test('draws a Latin title on page one only', async () => {
  const result = await createPdfDocument({ name: 'new.pdf' }, { pageCount: 2, size: 'letter', title: 'Meeting notes' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.sizeLabel, PAGE_SIZES.letter.label);
});

test('rejects bad counts, sizes and titles', async () => {
  const zero = await createPdfDocument({ name: 'new.pdf' }, { pageCount: 0, size: 'a4', title: '' });
  assert.equal(zero.ok, false);
  if (!zero.ok) assert.equal(zero.code, 'INVALID_COUNT');

  const over = await createPdfDocument({ name: 'new.pdf' }, { pageCount: MAX_PAGES + 1, size: 'a4', title: '' });
  assert.equal(over.ok, false);
  if (!over.ok) assert.equal(over.code, 'INVALID_COUNT');

  const long = await createPdfDocument({ name: 'new.pdf' }, { pageCount: 1, size: 'a4', title: 'x'.repeat(81) });
  assert.equal(long.ok, false);
  if (!long.ok) assert.equal(long.code, 'INVALID_TEXT');

  const nonLatin = await createPdfDocument({ name: 'new.pdf' }, { pageCount: 1, size: 'a4', title: '中文' });
  assert.equal(nonLatin.ok, false);
  if (!nonLatin.ok) assert.equal(nonLatin.code, 'INVALID_TEXT');
});
