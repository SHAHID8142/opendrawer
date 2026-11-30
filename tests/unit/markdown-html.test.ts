// SPDX-License-Identifier: AGPL-3.0-or-later
// Rendering is easy; making the output safe to open is the part worth testing, so both are.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  markdownToHtml,
  renderMarkdown,
  sanitiseHtml,
  wrapDocument,
} from '../../src/tools/markdown-html/markdown.ts';

test('renders headings, lists, links and code', () => {
  const html = renderMarkdown('# Title\n\n- one\n- two\n\n`code` and [a link](https://example.org)\n');
  assert.match(html, /<h1[^>]*>Title<\/h1>/);
  assert.match(html, /<li>one<\/li>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /href="https:\/\/example\.org"/);
});

test('tables and emphasis survive', () => {
  const html = renderMarkdown('| a | b |\n| --- | --- |\n| 1 | 2 |\n\n**bold** and *italic*');
  assert.match(html, /<table>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
});

test('scripts, iframes and handlers are removed from the output', () => {
  const dirty = '<p onclick="alert(1)">hi</p><script>alert(2)</script><iframe src="https://evil.test"></iframe>';
  const clean = sanitiseHtml(dirty);
  assert.doesNotMatch(clean, /script|iframe|onclick/i);
  assert.match(clean, /hi/);
});

test('javascript: URLs are dropped while real ones stay', () => {
  const html = sanitiseHtml('<a href="javascript:alert(1)">x</a><a href="https://ok.test">y</a><img src="javascript:void(0)">');
  assert.doesNotMatch(html, /javascript:/i);
  assert.match(html, /https:\/\/ok\.test/);
});

test('raw HTML in markdown is kept but cleaned', () => {
  const html = renderMarkdown('<img src="x.png" onerror="alert(1)"><b>bold</b>');
  assert.match(html, /<b>bold<\/b>/);
  assert.doesNotMatch(html, /onerror/i);
});

test('a standalone document is self-contained and escaped', () => {
  const document = wrapDocument('<p>body</p>', 'A & B <script>');
  assert.match(document, /^<!doctype html>/);
  assert.match(document, /<meta charset="utf-8"/);
  assert.match(document, /<title>A &amp; B &lt;script&gt;<\/title>/);
  // No external stylesheet, font or script may be referenced.
  assert.doesNotMatch(document, /https?:\/\//);
});

test('an empty document is refused, and a long one is capped', () => {
  assert.equal(markdownToHtml('   ', 'document', 'x').ok, false);
  const tooLong = 'a'.repeat(2_000_001);
  assert.equal(markdownToHtml(tooLong, 'fragment', 'x').ok, false);
});

test('the result reports a word count and the chosen export', () => {
  const document = markdownToHtml('# One\n\nTwo words here', 'document', 'Notes');
  assert.equal(document.ok, true);
  if (!document.ok) return;
  assert.equal(document.words, 5);
  assert.match(document.html, /<!doctype html>/);

  const fragment = markdownToHtml('# One', 'fragment', 'Notes');
  assert.equal(fragment.ok, true);
  if (fragment.ok) assert.doesNotMatch(fragment.html, /<!doctype/);
});
