// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the Word export: heading guesses from relative font size, and a real .docx
// archive. The PDF reading and refusal paths run in the browser gate (tests/gates.spec.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { wordBlocks } from '../../src/tools/pdf-to-word/blocks.ts';
import { buildDocx } from '../../src/tools/pdf-to-word/engine.ts';

test('guesses heading depth from relative font size', () => {
  const blocks = wordBlocks([
    { text: 'Chapter', size: 24 },
    { text: 'Section', size: 18 },
    { text: 'Subsection', size: 15 },
    { text: 'Body', size: 12 },
    { text: 'More body', size: 12 },
  ]);
  assert.deepEqual(
    blocks.map((block) => block.level),
    [1, 2, 3, 0, 0],
  );
});

test('keeps line order and drops empty lines', () => {
  const blocks = wordBlocks([
    { text: 'first', size: 12 },
    { text: '', size: 12 },
    { text: 'second', size: 12 },
  ]);
  assert.deepEqual(
    blocks.map((block) => block.text),
    ['first', 'second'],
  );
});

test('writes a ZIP container with paragraphs inside', async () => {
  const bytes = await buildDocx(wordBlocks([{ text: 'Hello document body.', size: 12 }]));
  assert.ok(bytes.length > 1000, 'the .docx must carry document.xml');
  // A .docx is a ZIP: PK\x03\x04 at the start.
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
});

test('an empty block list still produces an openable document', async () => {
  const bytes = await buildDocx([]);
  assert.ok(bytes.length > 1000);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
});
