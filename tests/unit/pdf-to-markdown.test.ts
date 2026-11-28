// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the markdown guesses: size-based headings, bullet shapes, body-size detection.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { bodySize, linesToMarkdown } from '../../src/tools/pdf-to-markdown/heuristics.ts';

test('detects the body size as the most common size', () => {
  const lines = [
    { text: 'small', size: 10 },
    { text: 'small again', size: 10 },
    { text: 'big', size: 22 },
  ];
  assert.equal(bodySize(lines), 10);
});

test('large lines become headings at the guessed level', () => {
  const markdown = linesToMarkdown([
    { text: 'The Report', size: 22 },
    { text: 'Chapter', size: 17 },
    { text: 'Note', size: 13.5 },
    { text: 'plain body text', size: 11 },
  ]);
  assert.equal(markdown, '# The Report\n\n## Chapter\n\n### Note\n\nplain body text');
});

test('dashes and numbered starts become bullets', () => {
  const markdown = linesToMarkdown([
    { text: '- first item', size: 11 },
    { text: '• second item', size: 11 },
    { text: '3. third item', size: 11 },
  ]);
  assert.equal(markdown, '- first item\n\n- second item\n\n- third item');
});

test('consecutive plain lines stay separated by one blank line', () => {
  const markdown = linesToMarkdown([
    { text: 'first paragraph', size: 11 },
    { text: 'second paragraph', size: 11 },
  ]);
  assert.equal(markdown, 'first paragraph\n\nsecond paragraph');
});
