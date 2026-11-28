// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves edit-text: shrink-to-fit maths, in-place replacement, and every guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';

import { editPdfLine, MAX_REPLACEMENT_LENGTH } from '../../src/tools/edit-text/engine.ts';
import { fitReplacement } from '../../src/tools/edit-text/layout.ts';

const measure = (text: string, size: number) => text.length * size * 0.5;

async function onePageWithText(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([300, 200]);
  page.drawText('Old line', { x: 50, y: 100, size: 12, font });
  return pdf.save();
}

test('keeps the original size while the replacement fits', () => {
  const fitted = fitReplacement(120, 12, 'New line', measure);
  assert.equal(fitted.size, 12);
  assert.equal(fitted.stillTooWide, false);
});

test('shrinks whole points until the replacement fits', () => {
  const fitted = fitReplacement(100, 12, 'A considerably longer replacement line', measure);
  assert.ok(fitted.size < 12, 'must shrink');
  assert.equal(fitted.stillTooWide, false);
});

test('floors at five points and flags a line that still will not fit', () => {
  const fitted = fitReplacement(40, 12, 'x'.repeat(60), measure);
  assert.equal(fitted.size, 5);
  assert.equal(fitted.stillTooWide, true);
});

test('replaces a line in place on a real PDF', async () => {
  const result = await editPdfLine(
    { name: 'a.pdf', bytes: await onePageWithText() },
    {
      pageNumber: 1,
      region: { x: 50, y: 100, width: 90, size: 12 },
      replacement: 'New line',
    },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.fittedSize, 12);
  assert.equal(result.stillTooWide, false);
});

test('rejects an empty replacement and pages outside the document', async () => {
  const bytes = await onePageWithText();
  const empty = await editPdfLine(
    { name: 'a.pdf', bytes },
    { pageNumber: 1, region: { x: 50, y: 100, width: 90, size: 12 }, replacement: '   ' },
  );
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'INVALID_TEXT');

  const beyond = await editPdfLine(
    { name: 'a.pdf', bytes },
    { pageNumber: 9, region: { x: 50, y: 100, width: 90, size: 12 }, replacement: 'New' },
  );
  assert.equal(beyond.ok, false);
  if (!beyond.ok) assert.equal(beyond.code, 'PAGE_OUT_OF_RANGE');
});

test('rejects an over-long replacement', async () => {
  const result = await editPdfLine(
    { name: 'a.pdf', bytes: await onePageWithText() },
    {
      pageNumber: 1,
      region: { x: 50, y: 100, width: 90, size: 12 },
      replacement: 'x'.repeat(MAX_REPLACEMENT_LENGTH + 1),
    },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'INVALID_TEXT');
});

test('refuses a file that is not a PDF', async () => {
  const result = await editPdfLine(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { pageNumber: 1, region: { x: 50, y: 100, width: 90, size: 12 }, replacement: 'New' },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NOT_PDF');
});
