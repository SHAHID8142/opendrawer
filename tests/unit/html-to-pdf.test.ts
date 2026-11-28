// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the HTML preparation: scripts stripped, handlers removed, page styles injected.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildPrintableDocument, stripScripts } from '../../src/tools/html-to-pdf/engine.ts';

test('removes script blocks, handlers and javascript: URLs', () => {
  const cleaned = stripScripts(
    '<p onclick="steal()">hi</p><script>evil()</script><a href="javascript:evil()">x</a>',
  );
  assert.equal(cleaned.includes('script'), false);
  assert.equal(cleaned.includes('onclick'), false);
  assert.equal(cleaned.includes('javascript:'), false);
  assert.equal(cleaned.includes('<p>hi</p>'), true);
  assert.equal(cleaned.includes('<a href="'), true);
});

test('wraps a fragment with the print page setup and charset', () => {
  const result = buildPrintableDocument('<h1>Notes</h1>');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.document.includes('<!doctype html>'), true);
  assert.equal(result.document.includes('@page{size:A4;margin:12mm}'), true);
  assert.equal(result.document.includes('charset="utf-8"'), true);
  assert.equal(result.document.includes('<h1>Notes</h1>'), true);
});

test('injects the print styles into a full document head', () => {
  const result = buildPrintableDocument('<html><head><title>t</title></head><body>ok</body></html>');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.document.includes('<head><title>t</title>'), false);
  assert.equal(result.document.includes('@page{size:A4'), true);
  assert.equal(result.document.includes('</html>'), true);
});

test('refuses an empty file', () => {
  assert.equal(buildPrintableDocument('   ').ok, false);
  const onlyScript = buildPrintableDocument('<script>evil()</script>');
  assert.equal(onlyScript.ok, false);
  if (!onlyScript.ok) assert.equal(onlyScript.code, 'EMPTY');
});
