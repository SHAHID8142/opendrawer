#!/usr/bin/env node
// Builds the synthetic fixture corpus into tmp/fixtures/ so contributors can test every
// tool without ever using a real document. tmp/ is gitignored; run it again any time.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const root = new URL('../', import.meta.url).pathname;
const outDir = join(root, 'tmp', 'fixtures');

const A4 = [595.28, 841.89];
const LETTER = [612, 792];

async function textPage(pdf, font, text, size = A4) {
  const page = pdf.addPage(size);
  page.drawText(text, { x: 56, y: size[1] - 84, size: 12, font, color: rgb(0.09, 0.08, 0.06) });
  return page;
}

async function simpleTextPdf(label) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  await textPage(pdf, font, `${label} — one page of ordinary text.`);
  return pdf.save();
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const written = [];

  // 1. One-page text: the smallest fixture every tool must accept.
  await writeFile(join(outDir, 'one-page-text.pdf'), await simpleTextPdf('One page'));
  written.push('one-page-text.pdf — 1 page of text');

  // 2. Twenty pages: pagination and progress surfaces.
  {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    for (let index = 1; index <= 20; index += 1) {
      await textPage(pdf, font, `Bulk document, page ${index} of 20.`);
    }
    await writeFile(join(outDir, 'twenty-pages.pdf'), await pdf.save());
    written.push('twenty-pages.pdf — 20 pages of text');
  }

  // 3. Rotated page: placement tools must respect the stored rotation.
  {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const page = await textPage(pdf, font, 'This page is stored with a 90 degree rotation.');
    page.setRotation({ type: 'degrees', angle: 90 });
    await writeFile(join(outDir, 'rotated-90.pdf'), await pdf.save());
    written.push('rotated-90.pdf — 1 page with /Rotate 90');
  }

  // 4. Mixed sizes: A4 and Letter in one document.
  {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    await textPage(pdf, font, 'A4 page.', A4);
    await textPage(pdf, font, 'US Letter page.', LETTER);
    await writeFile(join(outDir, 'mixed-sizes.pdf'), await pdf.save());
    written.push('mixed-sizes.pdf — 1 A4 page + 1 Letter page');
  }

  // 5. Large document: 500 pages of text.
  {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    for (let index = 1; index <= 500; index += 1) {
      await textPage(pdf, font, `Large document, page ${index} of 500.`);
    }
    await writeFile(join(outDir, 'large-500-pages.pdf'), await pdf.save());
    written.push('large-500-pages.pdf — 500 pages of text');
  }

  // 6. Truncated copy: a deliberately damaged file for the refusal paths.
  {
    const whole = Buffer.from(await simpleTextPdf('This file will be truncated.'));
    await writeFile(join(outDir, 'truncated.pdf'), whole.subarray(0, Math.floor(whole.length * 0.7)));
    written.push('truncated.pdf — 70% of a valid file, ends mid-object');
  }

  // 7. Zero-page document: pdf-lib allows it; tools must refuse it politely.
  {
    const pdf = await PDFDocument.create();
    await writeFile(join(outDir, 'zero-pages.pdf'), await pdf.save());
    written.push('zero-pages.pdf — a PDF with an empty page tree');
  }

  // 8. Encrypted and non-Latin fixtures cannot be produced with the shipped libraries:
  //    pdf-lib cannot encrypt and StandardFonts cover Latin only. Make them through the
  //    product instead: Protect PDF for an AES-256 file, then Unlock PDF for a copy.

  await writeFile(
    join(outDir, 'README.txt'),
    [
      'Synthetic fixtures, safe to share — no real documents were used.',
      '',
      ...written.map((line) => `- ${line}`),
      '',
      'To add: encrypted.pdf (Protect PDF with "correct horse battery staple"),',
      'then unlocked.pdf (Unlock PDF), and photos for the image tools.',
      'Non-Latin text fixtures need an embedded font the shipped libraries lack.',
      '',
      'Regenerate with: npm run fixtures',
    ].join('\n'),
  );
  console.log(`Wrote ${written.length} fixtures to tmp/fixtures/`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
