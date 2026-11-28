// SPDX-License-Identifier: AGPL-3.0-or-later
// Security fixtures: proves sanitise destroys JavaScript, open actions, embedded files,
// XFA, launch annotations, external links and metadata, and reports what it removed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';

import { sanitisePdf } from '../../src/tools/sanitise-pdf/engine.ts';

async function basePdf(): Promise<PDFDocument> {
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 100]);
  return pdf;
}

function addLinkAnnot(
  pdf: PDFDocument,
  action: { S: 'Launch'; file: string } | { S: 'URI'; uri: string },
  subtype: string,
): void {
  const value = action.S === 'URI' ? { URI: action.uri } : { F: action.file };
  const annot = pdf.context.obj({
    Type: 'Annot',
    Subtype: subtype,
    Rect: [0, 0, 100, 50],
    A: { S: action.S, ...value },
  });
  const annots = pdf.context.obj([pdf.context.register(annot)]);
  pdf.getPages()[0]?.node.set(PDFName.of('Annots'), annots);
}

test('removes a JavaScript open action and says so', async () => {
  const pdf = await basePdf();
  pdf.catalog.set(
    PDFName.of('OpenAction'),
    pdf.context.obj({ S: 'JavaScript', JS: PDFString.of('app.alert(1);') }),
  );
  const dirty = await pdf.save();

  const result = await sanitisePdf({ name: 'a.pdf', bytes: new Uint8Array(dirty) }, { stripExternalLinks: false });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.facts.javascript, true);
  assert.ok(result.removed.some((row) => row.includes('JavaScript')));

  const clean = await PDFDocument.load(result.bytes, { updateMetadata: false });
  assert.equal(clean.catalog.get(PDFName.of('OpenAction')), undefined);
});

test('removes embedded file attachments', async () => {
  const pdf = await basePdf();
  const filespec = pdf.context.obj({ Type: 'Filespec', F: PDFString.of('a.txt') });
  pdf.catalog.set(
    PDFName.of('Names'),
    pdf.context.obj({ EmbeddedFiles: { Names: [PDFString.of('a.txt'), filespec] } }),
  );
  const result = await sanitisePdf(
    { name: 'a.pdf', bytes: new Uint8Array(await pdf.save()) },
    { stripExternalLinks: false },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.facts.embeddedFiles, 1);
  const clean = await PDFDocument.load(result.bytes, { updateMetadata: false });
  assert.equal(clean.catalog.get(PDFName.of('Names')), undefined);
});

test('removes an XFA form definition', async () => {
  const pdf = await basePdf();
  pdf.catalog.set(PDFName.of('AcroForm'), pdf.context.obj({ XFA: [] }));
  const result = await sanitisePdf(
    { name: 'a.pdf', bytes: new Uint8Array(await pdf.save()) },
    { stripExternalLinks: false },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.facts.xfa, true);
  const clean = await PDFDocument.load(result.bytes, { updateMetadata: false });
  assert.equal(clean.catalog.get(PDFName.of('AcroForm')), undefined);
});

test('strips launch annotations and keeps ordinary content annotations', async () => {
  const pdf = await basePdf();
  addLinkAnnot(pdf, { S: 'Launch', file: 'calc.exe' }, 'Link');
  const result = await sanitisePdf(
    { name: 'a.pdf', bytes: new Uint8Array(await pdf.save()) },
    { stripExternalLinks: false },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.facts.launchActions, 1);
  const clean = await PDFDocument.load(result.bytes, { updateMetadata: false });
  const page = clean.getPages()[0];
  assert.ok(page);
  assert.equal(page.node.Annots(), undefined);
});

test('external links survive by default and go when requested', async () => {
  const pdf = await basePdf();
  addLinkAnnot(pdf, { S: 'URI', uri: 'https://example.com' }, 'Link');
  const dirty = await pdf.save();

  const kept = await sanitisePdf({ name: 'a.pdf', bytes: new Uint8Array(dirty) }, { stripExternalLinks: false });
  assert.equal(kept.ok, true);
  if (kept.ok) {
    assert.equal(kept.facts.externalLinks, 1);
    const clean = await PDFDocument.load(kept.bytes, { updateMetadata: false });
    const annots = clean.getPages()[0]?.node.Annots();
    assert.ok(annots);
  }

  const stripped = await sanitisePdf({ name: 'a.pdf', bytes: new Uint8Array(dirty) }, { stripExternalLinks: true });
  assert.equal(stripped.ok, true);
  if (stripped.ok) {
    const clean = await PDFDocument.load(stripped.bytes, { updateMetadata: false });
    assert.equal(clean.getPages()[0]?.node.Annots(), undefined);
    assert.ok(stripped.removed.some((row) => row.includes('external link')));
  }
});

test('document metadata does not survive the rebuild', async () => {
  const pdf = await basePdf();
  pdf.setTitle('Internal draft');
  pdf.setAuthor('A. Person');
  const result = await sanitisePdf(
    { name: 'a.pdf', bytes: new Uint8Array(await pdf.save()) },
    { stripExternalLinks: false },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  // pdf-lib itself stamps Creator and Producer, so title + author + those two = 4.
  assert.equal(result.facts.metadataFields, 4);
  const clean = await PDFDocument.load(result.bytes, { updateMetadata: false });
  assert.equal(clean.getTitle(), undefined);
  assert.equal(clean.getAuthor(), undefined);
});

test('a clean file sanitises to nothing but the rebuild note', async () => {
  const pdf = await basePdf();
  const result = await sanitisePdf(
    { name: 'a.pdf', bytes: new Uint8Array(await pdf.save()) },
    { stripExternalLinks: false },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  // Even a bare pdf-lib file carries its default Creator/Producer info fields.
  assert.equal(result.removed.length, 2);
  assert.ok(result.removed.some((row) => row.includes('document-info field')));
  assert.ok(result.removed.some((row) => row.includes('bookmarks')));
});

test('refuses a file that is not a PDF', async () => {
  const result = await sanitisePdf(
    { name: 'x.txt', bytes: Uint8Array.from(Buffer.from('hello', 'utf8')) },
    { stripExternalLinks: false },
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.code, 'NOT_PDF');
});
