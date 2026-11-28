// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the inspector reports structure honestly: pages, hazards, metadata and refusals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';

import { inspectPdf } from '../../src/tools/inspect-pdf/inspect.ts';

async function makeFile(build: (pdf: PDFDocument) => Promise<void>): Promise<File> {
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 100]);
  pdf.addPage([300, 150]);
  await build(pdf);
  // TS 6 excludes Uint8Array<ArrayBufferLike> from BlobPart; the cast is type-level only.
  const bytes = (await pdf.save()) as unknown as BlobPart;
  return new File([bytes], 'a.pdf', { type: 'application/pdf' });
}

test('describes pages, version and default metadata of a clean file', async () => {
  const result = await inspectPdf(await makeFile(async () => {}));
  assert.equal(result.pageCount, 2);
  assert.equal(result.mixedPageSizes, true);
  assert.deepEqual(result.pageSizes[0], { width: 200, height: 100, rotation: 0 });
  assert.ok(result.pdfVersion, 'a %PDF- header must be detected');
  assert.equal(result.encrypted, false);
  assert.equal(result.javascript, false);
  assert.equal(result.attachments, 0);
  assert.equal(result.xfa, false);
  // pdf-lib stamps its own creator/producer, so the software flag must appear.
  assert.ok(result.metadata.creator?.includes('pdf-lib'));
  assert.ok(result.flags.some((flag) => flag.text.includes('software')));
});

test('flags JavaScript, attachments and XFA when present', async () => {
  const result = await inspectPdf(
    await makeFile(async (pdf) => {
      pdf.catalog.set(
        PDFName.of('OpenAction'),
        pdf.context.obj({ S: 'JavaScript', JS: PDFString.of('app.alert(1);') }),
      );
      const filespec = pdf.context.obj({ Type: 'Filespec', F: PDFString.of('a.txt') });
      pdf.catalog.set(
        PDFName.of('Names'),
        pdf.context.obj({ EmbeddedFiles: { Names: [PDFString.of('a.txt'), filespec] } }),
      );
      pdf.catalog.set(PDFName.of('AcroForm'), pdf.context.obj({ XFA: [] }));
    }),
  );
  assert.equal(result.javascript, true);
  assert.equal(result.attachments, 1);
  assert.equal(result.xfa, true);
  assert.ok(result.flags.some((flag) => flag.text.includes('JavaScript')));
  assert.ok(result.flags.some((flag) => flag.text.includes('embedded file')));
});

test('surfaces author metadata as a privacy warning', async () => {
  const result = await inspectPdf(
    await makeFile(async (pdf) => {
      pdf.setTitle('Report');
      pdf.setAuthor('A. Person');
    }),
  );
  assert.equal(result.metadata.title, 'Report');
  assert.ok(result.flags.some((flag) => flag.text.includes('A. Person')));
});

test('refuses a file without a PDF header', async () => {
  const file = new File([Buffer.from('just some text', 'utf8')], 'x.pdf');
  await assert.rejects(inspectPdf(file), /does not start with a PDF header/);
});
