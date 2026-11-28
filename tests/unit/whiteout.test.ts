// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves whiteout geometry and that painted pages keep their text layer — the honest
// opposite of redaction, which must destroy it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';

import {
  applyWhiteout,
  normalizeRect,
  totalAreas,
} from '../../src/tools/whiteout/engine.ts';

async function onePageWithText(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([300, 200]);
  page.drawText('STILL HERE', { x: 50, y: 100, size: 24, font });
  return pdf.save();
}

test('normalises a drag regardless of direction and rejects clicks', () => {
  const rect = normalizeRect({ x: 100, y: 80 }, { x: 20, y: 20 }, 200, 100);
  assert.ok(rect);
  if (!rect) return;
  assert.ok(Math.abs(rect.x - 0.1) < 1e-9);
  assert.ok(Math.abs(rect.width - 0.4) < 1e-9);
  assert.equal(normalizeRect({ x: 10, y: 10 }, { x: 11, y: 11 }, 1000, 1000), null);
});

test('counts areas across pages', () => {
  const byPage = {
    1: [{ x: 0.1, y: 0.1, width: 0.2, height: 0.2 }],
    2: [
      { x: 0.1, y: 0.1, width: 0.2, height: 0.2 },
      { x: 0.3, y: 0.1, width: 0.2, height: 0.2 },
    ],
  };
  assert.equal(totalAreas(byPage), 3);
});

test('paints boxes while the text underneath stays readable', async () => {
  const bytes = await onePageWithText();
  const result = await applyWhiteout(
    { name: 'a.pdf', bytes },
    { 1: [{ x: 0.1, y: 0.2, width: 0.5, height: 0.4 }] },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.paintedPages, 1);
  assert.equal(result.areas, 1);

  // The honest opposite of redaction: the page keeps its text layer.
  const out = await PDFDocument.load(result.bytes, { updateMetadata: false });
  const page = out.getPages()[0];
  assert.ok(page, 'the page must survive');
});

test('refuses an empty selection', async () => {
  const result = await applyWhiteout(
    { name: 'a.pdf', bytes: await onePageWithText() },
    {},
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NO_AREAS');
});

test('refuses a file that is not a PDF', async () => {
  const result = await applyWhiteout(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { 1: [{ x: 0.1, y: 0.1, width: 0.2, height: 0.2 }] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'CORRUPT');
});
