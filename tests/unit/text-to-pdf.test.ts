// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves text-to-pdf: block parsing, wrapping, pagination, and the Latin-only refusal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';

import {
  MAX_INPUT_CHARS,
  layoutLines,
  parseBlocks,
} from '../../src/tools/text-to-pdf/layout.ts';
import { textToPdf } from '../../src/tools/text-to-pdf/engine.ts';

const measure = (sample: string, size: number, bold: boolean) => sample.length * size * 0.5 * (bold ? 1.1 : 1);

test('parses headings, bullets and paragraphs into blocks', () => {
  const blocks = parseBlocks('# Title\n\n- one\n- two\n\nBody line\ncontinues here.\n### Small');
  assert.deepEqual(
    blocks.map((block) => block.kind),
    ['heading1', 'bullet', 'paragraph', 'heading3'],
  );
  assert.deepEqual(blocks[1]?.lines, ['one', 'two']);
});

test('wraps long paragraphs and keeps wide single words whole with a flag', () => {
  const blocks = parseBlocks('word '.repeat(40).trim());
  const laid = layoutLines(blocks, measure);
  assert.ok(laid.lines.length > 1, 'a long paragraph must wrap');
  assert.equal(laid.overflow, false);

  // 90 characters at the test measure exceeds the 483-point column; a real word that wide is kept whole.
  const wide = layoutLines(parseBlocks('x'.repeat(90)), measure);
  assert.equal(wide.overflow, true);
  assert.equal(wide.lines.length, 1);
});

test('writes a multi-page PDF with headings, bullets and paragraphs', async () => {
  const paragraphs = Array.from({ length: 60 }, (_, index) => `Paragraph ${index + 1} with enough words to wrap across the column at least once or twice.`).join('\n\n');
  const result = await textToPdf({
    name: 'notes.txt',
    text: `# Report\n\n## Detail\n\n- first\n- second\n\n${paragraphs}`,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.ok(result.info.pages > 1, 'long text must paginate');
  assert.equal(result.info.overflowWords, false);

  const back = await PDFDocument.load(result.bytes, { updateMetadata: false });
  assert.equal(back.getPageCount(), result.info.pages);
});

test('rejects empty, oversize and non-Latin input', async () => {
  const empty = await textToPdf({ name: 'a.txt', text: '   ' });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'EMPTY');

  const oversize = await textToPdf({ name: 'a.txt', text: 'x'.repeat(MAX_INPUT_CHARS + 1) });
  assert.equal(oversize.ok, false);
  if (!oversize.ok) assert.equal(oversize.code, 'TOO_LONG');

  const nonLatin = await textToPdf({ name: 'a.txt', text: '中文 notes' });
  assert.equal(nonLatin.ok, false);
  if (!nonLatin.ok) assert.equal(nonLatin.code, 'INVALID_TEXT');
});

test('a bare pdf-lib document has no text of its own', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([595.28, 841.89]);
  pdf.embedFont(StandardFonts.Helvetica);
  assert.equal(pdf.getTitle(), undefined);
});
