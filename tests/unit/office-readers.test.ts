// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the Office readers against files made by real producers: the docx library writes,
// our reader reads; pptxgenjs writes, our reader reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Document, HeadingLevel, Packer, Paragraph } from 'docx';
import PptxGenJS from 'pptxgenjs';

import { docxToMarkdown, paragraphsFromText, readDocx } from '../../src/lib/docx-text.ts';
import { pptxToMarkdown, readPptx, slidesFromOutline } from '../../src/lib/pptx-text.ts';

async function makeDocx(): Promise<Uint8Array> {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ text: 'Quarterly report', heading: HeadingLevel.HEADING_1 }),
          new Paragraph({ text: 'Revenue grew in every region.' }),
          new Paragraph({ text: 'Next steps', heading: HeadingLevel.HEADING_2 }),
          new Paragraph({ text: 'Hire support staff.' }),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}

async function makePptx(): Promise<Uint8Array> {
  const deck = new PptxGenJS();
  const first = deck.addSlide();
  first.addText('Launch plan', { x: 0.5, y: 0.4, w: 9, h: 1, fontSize: 28 });
  first.addText('Ship the beta\nTell the customers', { x: 0.5, y: 1.6, w: 9, h: 3, bullet: true });
  const second = deck.addSlide();
  second.addText('Risks', { x: 0.5, y: 0.4, w: 9, h: 1, fontSize: 28 });
  second.addText('Hiring is slow', { x: 0.5, y: 1.6, w: 9, h: 3, bullet: true });
  const data = await deck.write({ outputType: 'arraybuffer' });
  return new Uint8Array(data as ArrayBuffer);
}

test('reads a .docx made by the docx library, with heading levels', async () => {
  const result = await readDocx(await makeDocx());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(
    result.paragraphs.map((paragraph) => [paragraph.level, paragraph.text]),
    [
      [1, 'Quarterly report'],
      [0, 'Revenue grew in every region.'],
      [2, 'Next steps'],
      [0, 'Hire support staff.'],
    ],
  );
});

test('converts those paragraphs to Markdown', async () => {
  const result = await readDocx(await makeDocx());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const markdown = docxToMarkdown(result.paragraphs);
  assert.match(markdown, /^# Quarterly report\n\nRevenue grew/);
  assert.match(markdown, /## Next steps/);
});

test('reads text and headings from a plain-text outline', () => {
  const paragraphs = paragraphsFromText('# Title\n\nFirst line\nsecond line\n\n## Section\n- one\n- two\n');
  assert.deepEqual(paragraphs, [
    { text: 'Title', level: 1 },
    { text: 'First line second line', level: 0 },
    { text: 'Section', level: 2 },
    { text: '• one', level: 0 },
    { text: '• two', level: 0 },
  ]);
});

test('refuses a file that is not a .docx', async () => {
  const result = await readDocx(new TextEncoder().encode('plain text'));
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /not a \.docx/);
});

test('reads a .pptx made by pptxgenjs in slide order', async () => {
  const result = await readPptx(await makePptx());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.slides.length, 2);
  assert.equal(result.slides[0]?.lines[0]?.text, 'Launch plan');
  assert.ok(result.slides[0]?.lines.some((line) => line.text.includes('Ship the beta')));
  assert.equal(result.slides[1]?.lines[0]?.text, 'Risks');
});

test('renders a deck as Markdown, one section per slide', async () => {
  const result = await readPptx(await makePptx());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const markdown = pptxToMarkdown(result.slides);
  assert.match(markdown, /## Slide 1: Launch plan/);
  assert.match(markdown, /## Slide 2: Risks/);
});

test('turns an outline into slides with bullets', () => {
  const slides = slidesFromOutline('# One\n- a\n- b\n\n# Two\ntext line\n');
  assert.deepEqual(slides, [
    { title: 'One', bullets: ['a', 'b'] },
    { title: 'Two', bullets: ['text line'] },
  ]);
});

test('an outline without headings still produces one slide', () => {
  const slides = slidesFromOutline('- only a bullet');
  assert.deepEqual(slides, [{ title: '', bullets: ['only a bullet'] }]);
});

test('refuses a file that is not a .pptx', async () => {
  const result = await readPptx(new TextEncoder().encode('nope'));
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /not a \.pptx/);
});
