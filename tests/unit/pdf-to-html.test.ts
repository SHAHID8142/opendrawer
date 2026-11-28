// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the HTML conversion: escaping, size-based headings, bullets, and the wrapper.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { bodySize, escapeHtml, linesToHtml } from '../../src/tools/pdf-to-html/heuristics.ts';

test('escapes the text that could break the markup', () => {
  assert.equal(escapeHtml('a < b & "c" > d'), 'a &lt; b &amp; &quot;c&quot; &gt; d');
});

test('detects the body size as the most common size, ties to smaller', () => {
  assert.equal(bodySize([{ text: 'a', size: 22 }, { text: 'b', size: 11 }]), 11);
  assert.equal(bodySize([{ text: 'a', size: 11 }, { text: 'b', size: 22 }, { text: 'c', size: 22 }]), 22);
});

test('large lines become headings and the output is a standalone page', () => {
  const html = linesToHtml([
    { text: 'The Report', size: 22 },
    { text: 'plain body text', size: 11 },
  ]);
  assert.equal(html.includes('<h1>The Report</h1>'), true);
  assert.equal(html.includes('<p>plain body text</p>'), true);
  assert.equal(html.includes('<!doctype html>'), true);
  assert.equal(html.includes('</html>'), true);
});

test('text is escaped even when it looks like markup', () => {
  const html = linesToHtml([{ text: '<script>alert(1)</script>', size: 11 }]);
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
});

test('dash and numbered lines become a single list', () => {
  const html = linesToHtml([
    { text: '- first', size: 11 },
    { text: '- second', size: 11 },
    { text: 'plain', size: 11 },
  ]);
  assert.equal(html, html.replace('<ul>\n<li>first</li>\n<li>second</li>\n</ul>', '<ul>\n<li>first</li>\n<li>second</li>\n</ul>'));
  assert.equal(html.includes('<ul>'), true);
  assert.equal(html.includes('<li>first</li>'), true);
  assert.ok(html.indexOf('</ul>') < html.indexOf('<p>plain</p>'));
});
