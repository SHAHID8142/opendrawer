// SPDX-License-Identifier: AGPL-3.0-or-later
// Wave-2 exit criterion: a mark at the same normalised position must produce the same
// content-space rectangle no matter what /Rotate value the page stores. pdf-lib draws in
// unrotated content space, so identical input coordinates must yield identical geometry.
// Rectangles are read back through PDF.js's operator list, not by grepping raw bytes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { degrees, PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

import { applyMarks } from '../../src/tools/annotate/engine.ts';
import { applyWhiteout } from '../../src/tools/whiteout/engine.ts';

const MARK = { x: 0.1, y: 0.2, width: 0.5, height: 0.3 };

async function rotatedPagePdf(rotation: 0 | 90 | 180 | 270): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([400, 300]);
  page.drawText('target line', { x: 40, y: 60, size: 14, font });
  page.setRotation(degrees(rotation));
  return pdf.save();
}

/** Every path the first page draws, as its coordinate array in content space. */
async function paths(bytes: Uint8Array): Promise<number[][]> {
  // Standard fonts live in node_modules here; without them PDF.js warns for every save.
  const loading = getDocument({
    data: bytes,
    useSystemFonts: false,
    standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/',
  });
  const doc = await loading.promise;
  try {
    const page = await doc.getPage(1);
    const ops = await page.getOperatorList();
    const found: number[][] = [];
    for (let index = 0; index < ops.fnArray.length; index += 1) {
      if (ops.fnArray[index] !== OPS.constructPath) continue;
      const args = ops.argsArray[index] as unknown[];
      const coords = args[1];
      if (coords && typeof coords === 'object') found.push(Array.from(coords as ArrayLike<number>));
    }
    page.cleanup();
    return found;
  } finally {
    await loading.destroy();
  }
}

test('annotate marks land at identical content-space coordinates across rotations', async () => {
  const outputs: { bytes: Uint8Array; markedPages: number }[] = [];
  for (const rotation of [0, 90, 180, 270] as const) {
    const result = await applyMarks(
      { name: 'a.pdf', bytes: await rotatedPagePdf(rotation) },
      { mode: 'strike', byPage: { 1: [MARK] } },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    outputs.push(result);
  }
  for (const output of outputs) assert.equal(output.markedPages, 1);

  const boxes = await Promise.all(outputs.map((output) => paths(output.bytes)));
  for (const box of boxes) assert.equal(box.length, boxes[0]?.length);
  assert.ok((boxes[0]?.length ?? 0) > 0, 'the strike mark must draw a path');
  for (const box of boxes) assert.deepEqual(box, boxes[0]);
});

test('whiteout boxes land at identical content-space coordinates across rotations', async () => {
  const outputs: Uint8Array[] = [];
  for (const rotation of [0, 90, 180, 270] as const) {
    const result = await applyWhiteout(
      { name: 'a.pdf', bytes: await rotatedPagePdf(rotation) },
      { 1: [MARK] },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    outputs.push(result.bytes);
  }
  const boxes = await Promise.all(outputs.map((bytes) => paths(bytes)));
  assert.ok((boxes[0]?.length ?? 0) > 0, 'the whiteout must draw a path');
  for (const box of boxes) assert.deepEqual(box, boxes[0]);
});
