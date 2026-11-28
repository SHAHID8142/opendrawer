// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves duplication inserts each copy right after its original and rejects bad selections.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import { duplicatePdf } from '../../src/tools/duplicate-pages/engine.ts';

async function makePdf(pages: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let index = 0; index < pages; index += 1) pdf.addPage([100 + index, 100]);
  return pdf.save();
}

async function widths(bytes: Uint8Array): Promise<number[]> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((page) => Math.round(page.getWidth()));
}

test('inserts a copy of the chosen page after its original', async () => {
  const result = await duplicatePdf({ name: 'a.pdf', bytes: await makePdf(3) }, [2]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.originalPages, 3);
  assert.equal(result.addedPages, 1);
  assert.deepEqual(await widths(result.bytes), [100, 101, 101, 102]);
});

test('duplicates first and last pages of a short document', async () => {
  const result = await duplicatePdf({ name: 'a.pdf', bytes: await makePdf(2) }, [1, 2]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(await widths(result.bytes), [100, 100, 101, 101]);
});

test('treats a repeated page number as one duplicate', async () => {
  const result = await duplicatePdf({ name: 'a.pdf', bytes: await makePdf(2) }, [2, 2, 2]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.addedPages, 1);
});

test('rejects an empty selection', async () => {
  const result = await duplicatePdf({ name: 'a.pdf', bytes: await makePdf(2) }, []);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.code, 'EMPTY');
});

test('rejects a page number outside the document', async () => {
  const result = await duplicatePdf({ name: 'a.pdf', bytes: await makePdf(2) }, [3]);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.code, 'INVALID_SELECTION');
});

test('refuses a file that is not a PDF', async () => {
  const result = await duplicatePdf(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hi', 'utf8')) },
    [1],
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.code, 'NOT_PDF');
});
