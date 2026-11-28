// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the pure diff half of compare-pdf; the browser extraction path is covered by the
// Playwright flow in tests/gates.spec.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MAX_LINES } from '../../src/lib/diff-lines.ts';
import { diffPdfTexts } from '../../src/tools/compare-pdf/engine.ts';

const options = { ignoreCase: false, ignoreTrailingWhitespace: true };

test('finds no differences between identical texts', () => {
  const result = diffPdfTexts('a.pdf', 'b.pdf', 'alpha\nbeta', 'alpha\nbeta', options);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.diff.added, 0);
  assert.equal(result.diff.removed, 0);
  assert.equal(result.diff.unchanged, 2);
});

test('reports added and removed lines between versions', () => {
  const result = diffPdfTexts('old.pdf', 'new.pdf', 'alpha\nbeta', 'alpha\ngamma\ndelta', options);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.diff.removed, 1);
  assert.equal(result.diff.added, 2);
});

test('case and trailing-space rules follow the options', () => {
  const strict = diffPdfTexts('a.pdf', 'b.pdf', 'Hello', 'hello', options);
  assert.equal(strict.ok, true);
  if (!strict.ok) return;
  assert.equal(strict.diff.unchanged, 0);
  const loose = diffPdfTexts('a.pdf', 'b.pdf', 'Hello', 'hello', { ignoreCase: true, ignoreTrailingWhitespace: true });
  assert.equal(loose.ok, true);
  if (!loose.ok) return;
  assert.equal(loose.diff.unchanged, 1);
});

test('an over-long side is refused with the line cap named', () => {
  const big = 'line\n'.repeat(MAX_LINES * 200 + 1);
  const result = diffPdfTexts('a.pdf', 'b.pdf', big, 'alpha', options);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'TOO_MANY_LINES');
});
