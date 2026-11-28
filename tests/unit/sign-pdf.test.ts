// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves both signing paths: image placement (PNG/JPEG sniffing) and typed names, plus guards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import {
  placeSignatureImage,
  typeSignatureName,
} from '../../src/tools/sign-pdf/engine.ts';

// A 1x1 transparent PNG, base64-encoded from the canonical minimal PNG.
const PNG_1PX = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  ),
);

async function onePage(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 200]);
  return pdf.save();
}

test('places a signature image on chosen pages', async () => {
  const result = await placeSignatureImage(
    { name: 'a.pdf', bytes: await onePage() },
    { image: { name: 'sig.png', bytes: PNG_1PX }, placement: 'bottom-right', widthMm: 45, marginMm: 15, pages: [1] },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.placed, 1);
});

test('refuses a signature image that is not PNG or JPEG', async () => {
  const result = await placeSignatureImage(
    { name: 'a.pdf', bytes: await onePage() },
    { image: { name: 'sig.gif', bytes: Uint8Array.from(Buffer.from('GIF89a', 'utf8')) }, placement: 'bottom-right', widthMm: 45, marginMm: 15, pages: [1] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'UNSUPPORTED_IMAGE');
});

test('types a name on chosen pages', async () => {
  const result = await typeSignatureName(
    { name: 'a.pdf', bytes: await onePage() },
    { typedName: 'A. Person', placement: 'bottom-right', sizePt: 24, marginMm: 15, pages: [1] },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.placed, 1);
});

test('rejects an empty typed name', async () => {
  const result = await typeSignatureName(
    { name: 'a.pdf', bytes: await onePage() },
    { typedName: '   ', placement: 'bottom-right', sizePt: 24, marginMm: 15, pages: [1] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'INVALID_TEXT');
});

test('rejects pages outside the document', async () => {
  const result = await typeSignatureName(
    { name: 'a.pdf', bytes: await onePage() },
    { typedName: 'A. Person', placement: 'bottom-right', sizePt: 24, marginMm: 15, pages: [4] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'PAGE_OUT_OF_RANGE');
});

test('refuses a file that is not a PDF', async () => {
  const result = await placeSignatureImage(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { image: { name: 'sig.png', bytes: PNG_1PX }, placement: 'bottom-right', widthMm: 45, marginMm: 15, pages: [1] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NOT_PDF');
});
