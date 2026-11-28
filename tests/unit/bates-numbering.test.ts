// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves label composition, padding, and the engine guards for Bates numbering.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import {
  addBatesNumbers,
  composeBatesLabel,
  MAX_BATES_PREFIX,
} from '../../src/tools/bates-numbering/engine.ts';

async function pdfOf(pages: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let index = 0; index < pages; index += 1) pdf.addPage([300, 200]);
  return pdf.save();
}

test('composes labels with prefix, zero padding and suffix', () => {
  assert.equal(composeBatesLabel('ABC-', '', 1, 6), 'ABC-000001');
  assert.equal(composeBatesLabel('', '/END', 42, 1), '42/END');
  assert.equal(composeBatesLabel('X', 'Y', 7, 3), 'X007Y');
});

test('numbers every page sequentially and reports the range', async () => {
  const result = await addBatesNumbers(
    { name: 'a.pdf', bytes: await pdfOf(3) },
    { prefix: 'EX-', suffix: '', start: 5, digits: 4, placement: 'bottom-right', sizePt: 10, marginMm: 10 },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.pages, 3);
  assert.equal(result.firstLabel, 'EX-0005');
  assert.equal(result.lastLabel, 'EX-0007');
});

test('rejects a non-Latin prefix before touching the file', async () => {
  const result = await addBatesNumbers(
    { name: 'a.pdf', bytes: await pdfOf(1) },
    { prefix: '№', suffix: '', start: 1, digits: 6, placement: 'bottom-right', sizePt: 10, marginMm: 10 },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'INVALID_OPTIONS');
});

test('rejects an over-long prefix and bad start or padding', async () => {
  const bytes = await pdfOf(1);
  const long = await addBatesNumbers(
    { name: 'a.pdf', bytes },
    { prefix: 'x'.repeat(MAX_BATES_PREFIX + 1), suffix: '', start: 1, digits: 6, placement: 'bottom-right', sizePt: 10, marginMm: 10 },
  );
  assert.equal(long.ok, false);
  if (!long.ok) assert.equal(long.code, 'INVALID_OPTIONS');

  const zero = await addBatesNumbers(
    { name: 'a.pdf', bytes },
    { prefix: '', suffix: '', start: 0, digits: 6, placement: 'bottom-right', sizePt: 10, marginMm: 10 },
  );
  assert.equal(zero.ok, false);
  if (!zero.ok) assert.equal(zero.code, 'INVALID_OPTIONS');

  const pad = await addBatesNumbers(
    { name: 'a.pdf', bytes },
    { prefix: '', suffix: '', start: 1, digits: 12, placement: 'bottom-right', sizePt: 10, marginMm: 10 },
  );
  assert.equal(pad.ok, false);
  if (!pad.ok) assert.equal(pad.code, 'INVALID_OPTIONS');
});

test('refuses a file that is not a PDF', async () => {
  const result = await addBatesNumbers(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { prefix: 'A', suffix: '', start: 1, digits: 6, placement: 'bottom-right', sizePt: 10, marginMm: 10 },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NOT_PDF');
});
