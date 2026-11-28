// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves blank insertion: positions, neighbour-matched sizes, and every guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import { insertBlankPages, MAX_INSERT_COUNT } from '../../src/tools/insert-blank/engine.ts';

async function mixedPdf(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 100]);
  pdf.addPage([300, 150]);
  return pdf.save();
}

async function sizes(bytes: Uint8Array): Promise<string[]> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((page) => `${Math.round(page.getWidth())}x${Math.round(page.getHeight())}`);
}

test('inserts after page 1 and matches its size', async () => {
  const result = await insertBlankPages(
    { name: 'a.pdf', bytes: await mixedPdf() },
    { afterPage: 1, count: 1 },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.newPageCount, 3);
  assert.deepEqual(await sizes(result.bytes), ['200x100', '200x100', '300x150']);
});

test('position 0 inserts before the first page and copies it', async () => {
  const result = await insertBlankPages(
    { name: 'a.pdf', bytes: await mixedPdf() },
    { afterPage: 0, count: 2 },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.inserted, 2);
  assert.deepEqual(await sizes(result.bytes), ['200x100', '200x100', '200x100', '300x150']);
});

test('the last page position adds blanks at the end', async () => {
  const result = await insertBlankPages(
    { name: 'a.pdf', bytes: await mixedPdf() },
    { afterPage: 2, count: 1 },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(await sizes(result.bytes), ['200x100', '300x150', '300x150']);
});

test('rejects positions outside the document and bad counts', async () => {
  const bytes = await mixedPdf();
  const beyond = await insertBlankPages({ name: 'a.pdf', bytes }, { afterPage: 3, count: 1 });
  assert.equal(beyond.ok, false);
  if (!beyond.ok) assert.equal(beyond.code, 'INVALID_POSITION');

  const negative = await insertBlankPages({ name: 'a.pdf', bytes }, { afterPage: -1, count: 1 });
  assert.equal(negative.ok, false);
  if (!negative.ok) assert.equal(negative.code, 'INVALID_POSITION');

  const tooMany = await insertBlankPages(
    { name: 'a.pdf', bytes },
    { afterPage: 1, count: MAX_INSERT_COUNT + 1 },
  );
  assert.equal(tooMany.ok, false);
  if (!tooMany.ok) assert.equal(tooMany.code, 'INVALID_COUNT');

  const zero = await insertBlankPages({ name: 'a.pdf', bytes }, { afterPage: 1, count: 0 });
  assert.equal(zero.ok, false);
  if (!zero.ok) assert.equal(zero.code, 'INVALID_COUNT');
});

test('refuses a file that is not a PDF', async () => {
  const result = await insertBlankPages(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { afterPage: 1, count: 1 },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NOT_PDF');
});
