// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves date formatting styles, calendar validation, and the engine's guards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import { addDateStamp, formatDate } from '../../src/tools/date-stamp/engine.ts';

test('formats the three styles from an ISO date', () => {
  assert.equal(formatDate('2026-11-29', 'iso'), '2026-11-29');
  assert.equal(formatDate('2026-11-29', 'slash'), '29/11/2026');
  assert.equal(formatDate('2026-11-29', 'long'), '29 Nov 2026');
});

test('rejects impossible calendar dates and malformed input', () => {
  assert.equal(formatDate('2026-02-30', 'iso'), null);
  assert.equal(formatDate('2026-13-01', 'slash'), null);
  assert.equal(formatDate('29 Nov 2026', 'long'), null);
  assert.equal(formatDate('', 'iso'), null);
});

test('stamps the composed date onto chosen pages', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  const result = await addDateStamp(
    { name: 'a.pdf', bytes: await pdf.save() },
    { date: '2026-11-29', style: 'long', placement: 'top-right', sizePt: 12, marginMm: 10, pages: [1] },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.label, '29 Nov 2026');
  assert.equal(result.placed, 1);
});

test('rejects an impossible date before touching the file', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([100, 100]);
  const result = await addDateStamp(
    { name: 'a.pdf', bytes: await pdf.save() },
    { date: '2026-02-30', style: 'iso', placement: 'top-right', sizePt: 12, marginMm: 10, pages: [1] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'INVALID_DATE');
});

test('rejects pages outside the document', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([100, 100]);
  const result = await addDateStamp(
    { name: 'a.pdf', bytes: await pdf.save() },
    { date: '2026-11-29', style: 'iso', placement: 'top-right', sizePt: 12, marginMm: 10, pages: [3] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'PAGE_OUT_OF_RANGE');
});

test('refuses a file that is not a PDF', async () => {
  const result = await addDateStamp(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { date: '2026-11-29', style: 'iso', placement: 'top-right', sizePt: 12, marginMm: 10, pages: [1] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NOT_PDF');
});
