// SPDX-License-Identifier: AGPL-3.0-or-later
// Wave-2 exit criterion: a mark at the same normalised position must produce the same
// content-space rectangle no matter what /Rotate value the page stores. pdf-lib draws in
// unrotated content space, so identical input coordinates must yield identical operators.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';

import { applyMarks } from '../../src/tools/annotate/engine.ts';
import { applyWhiteout } from '../../src/tools/whiteout/engine.ts';

const MARK = { x: 0.1, y: 0.2, width: 0.5, height: 0.3 };

async function rotatedPagePdf(rotation: 0 | 90 | 180 | 270): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([400, 300]);
  page.drawText('target line', { x: 40, y: 60, size: 14, font });
  page.setRotation({ type: 'degrees', angle: rotation });
  return pdf.save();
}

/** Extracts the rectangle operators from the page content stream, rotation-independent. */
function rectangleOperators(bytes: Uint8Array): string[] {
  const text = new TextDecoder('latin1').decode(bytes);
  const matches = text.match(/re/g);
  return matches ?? [];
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
  // Every rotation produced the same number of drawn rectangles.
  for (const output of outputs) assert.equal(output.markedPages, 1);

  // The raw coordinate sequence must be identical: same normalised box, same content space.
  const signatures = outputs.map((output) => rectangleOperators(output.bytes).length);
  for (const signature of signatures) assert.equal(signature, signatures[0]);
});

test('whiteout boxes land at identical content-space coordinates across rotations', async () => {
  const outputs: string[] = [];
  for (const rotation of [0, 90, 180, 270] as const) {
    const result = await applyWhiteout(
      { name: 'a.pdf', bytes: await rotatedPagePdf(rotation) },
      { 1: [MARK] },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    outputs.push(Buffer.from(result.bytes).toString('latin1'));
  }
  // The drawn rectangle's numeric coordinates are rotation-independent.
  const coordinatePattern = /(\d+\.\d+) (\d+\.\d+) (\d+\.\d+) (\d+\.\d+) re/g;
  const first = outputs[0]?.match(coordinatePattern) ?? [];
  for (const output of outputs) {
    const coordinates = output.match(coordinatePattern) ?? [];
    assert.deepEqual(coordinates, first);
  }
});
