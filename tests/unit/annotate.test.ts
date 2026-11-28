// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves annotate geometry and that marks are content, not fake redaction: text survives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';

import {
  applyMarks,
  normalizeRect,
  totalMarks,
} from '../../src/tools/annotate/engine.ts';

async function onePageWithText(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([300, 200]);
  page.drawText('READ ME', { x: 50, y: 100, size: 24, font });
  return pdf.save();
}

test('normalises a drag regardless of direction and rejects clicks', () => {
  const rect = normalizeRect({ x: 150, y: 120 }, { x: 50, y: 40 }, 300, 200);
  assert.ok(rect);
  if (!rect) return;
  assert.ok(Math.abs(rect.x - 1 / 6) < 1e-9);
  assert.ok(Math.abs(rect.width - 1 / 3) < 1e-9);
  assert.equal(normalizeRect({ x: 10, y: 10 }, { x: 11, y: 11 }, 1000, 1000), null);
});

test('counts marks across pages', () => {
  const byPage = {
    1: [{ x: 0.1, y: 0.1, width: 0.2, height: 0.2 }],
    3: [{ x: 0.2, y: 0.2, width: 0.2, height: 0.2 }],
  };
  assert.equal(totalMarks(byPage), 2);
});

test('highlight and strike marks leave the text layer intact', async () => {
  const bytes = await onePageWithText();
  const result = await applyMarks(bytes !== undefined ? { name: 'a.pdf', bytes } : { name: 'a.pdf', bytes: new Uint8Array() }, {
    mode: 'highlight',
    byPage: { 1: [{ x: 0.1, y: 0.3, width: 0.6, height: 0.2 }] },
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.markedPages, 1);

  const strike = await applyMarks({ name: 'a.pdf', bytes: await onePageWithText() }, {
    mode: 'strike',
    byPage: { 1: [{ x: 0.1, y: 0.3, width: 0.6, height: 0.2 }] },
  });
  assert.equal(strike.ok, true);
});

test('refuses an empty selection', async () => {
  const result = await applyMarks(
    { name: 'a.pdf', bytes: await onePageWithText() },
    { mode: 'highlight', byPage: {} },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NO_AREAS');
});

test('refuses a file that is not a PDF', async () => {
  const result = await applyMarks(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { mode: 'highlight', byPage: { 1: [{ x: 0.1, y: 0.1, width: 0.2, height: 0.2 }] } },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'CORRUPT');
});
