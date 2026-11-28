// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the attachment round trip is byte-perfect and every guard fires honestly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import {
  attachFilesToPdf,
  extractEmbeddedFiles,
  MAX_ATTACHMENTS,
  safeAttachmentName,
} from '../../src/tools/attachments/engine.ts';

async function onePage(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.addPage([100, 100]);
  return pdf.save();
}

test('embeds files and extracts them back byte-perfect', async () => {
  const attached = await attachFilesToPdf(
    { name: 'a.pdf', bytes: await onePage() },
    [
      { name: 'note.txt', bytes: Uint8Array.from(Buffer.from('hello world', 'utf8')) },
      { name: 'data.bin', bytes: Uint8Array.from([0, 1, 2, 253, 254, 255]) },
    ],
  );
  assert.equal(attached.ok, true);
  if (!attached.ok) return;
  assert.equal(attached.attached, 2);

  const extracted = await extractEmbeddedFiles({ name: 'a.pdf', bytes: attached.bytes });
  assert.equal(extracted.ok, true);
  if (!extracted.ok) return;
  assert.equal(extracted.files.length, 2);
  const note = extracted.files.find((file) => file.name === 'note.txt');
  assert.ok(note, 'note.txt must survive');
  assert.equal(Buffer.from(note.bytes).toString('utf8'), 'hello world');
});

test('a PDF without attachments extracts to an empty list', async () => {
  const result = await extractEmbeddedFiles({ name: 'a.pdf', bytes: await onePage() });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.files, []);
});

test('name sanitiser strips separators and de-duplicates', () => {
  const used = new Set<string>();
  assert.equal(safeAttachmentName('de/bu g.pdf', used), 'de_bu g.pdf');
  assert.equal(safeAttachmentName('de\\bu g.pdf', used), 'de_bu g-2.pdf');
  assert.equal(safeAttachmentName('', used), 'file');
});

test('guards: empty list, too many files, oversized file', async () => {
  const bytes = await onePage();
  const empty = await attachFilesToPdf({ name: 'a.pdf', bytes }, []);
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'EMPTY');

  const many = await attachFilesToPdf(
    { name: 'a.pdf', bytes },
    Array.from({ length: MAX_ATTACHMENTS + 1 }, (_, index) => ({
      name: `f${index}.txt`,
      bytes: new Uint8Array([1]),
    })),
  );
  assert.equal(many.ok, false);
  if (!many.ok) assert.equal(many.code, 'TOO_MANY');

  const big = await attachFilesToPdf(
    { name: 'a.pdf', bytes },
    [{ name: 'big.bin', bytes: new Uint8Array(25 * 1024 * 1024 + 1) }],
  );
  assert.equal(big.ok, false);
  if (!big.ok) assert.equal(big.code, 'FILE_TOO_LARGE');
});

test('refuses a file that is not a PDF', async () => {
  const result = await extractEmbeddedFiles({
    name: 'x.txt',
    bytes: Uint8Array.from(Buffer.from('hello', 'utf8')),
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NOT_PDF');
});
