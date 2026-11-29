// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the JSON formatter: indentation, minifying, key sorting, stats and the error
// message that points at a line and column.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formatJson } from '../../src/tools/json-format/format.ts';
import { findJsonSyntaxError } from '../../src/tools/json-format/validate.ts';

const twoSpaces = { indent: 2 as const, sortKeys: false };

test('pretty-prints with two spaces', () => {
  const result = formatJson('{"b":1,"a":[2,3]}', twoSpaces);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.text, '{\n  "b": 1,\n  "a": [\n    2,\n    3\n  ]\n}');
});

test('minifies when the indent is zero', () => {
  const result = formatJson('{\n  "a": 1\n}', { indent: 0, sortKeys: false });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.text, '{"a":1}');
});

test('sorts keys at every depth without touching array order', () => {
  const result = formatJson('{"b":{"z":1,"y":2},"a":[3,1]}', { indent: 0, sortKeys: true });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.text, '{"a":[3,1],"b":{"y":2,"z":1}}');
});

test('counts keys and reports nesting depth', () => {
  const result = formatJson('{"a":{"b":1},"c":[{"d":2}]}', twoSpaces);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.stats.keys, 4);
  assert.equal(result.stats.depth, 3);
});

test('reports a broken document as a line and column', () => {
  const result = formatJson('{\n  "a": 1,\n  "b": }\n', twoSpaces);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /line 3/);
  assert.match(result.message, /not valid JSON/);
});

test('refuses an empty document and an oversized one', () => {
  const empty = formatJson('   ', twoSpaces);
  assert.equal(empty.ok, false);
  const huge = formatJson(`"${'a'.repeat(5_000_001)}"`, twoSpaces);
  assert.equal(huge.ok, false);
  if (huge.ok) return;
  assert.match(huge.message, /stops at/);
});

test('accepts a top-level scalar', () => {
  const result = formatJson('42', twoSpaces);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.text, '42');
  assert.equal(result.stats.depth, 0);
});

test('the scanner names the exact fault for common mistakes', () => {
  const cases: { text: string; reason: RegExp }[] = [
    { text: "{'a': 1}", reason: /double-quoted string/ },
    { text: '{"a": 1,}', reason: /key must be a double-quoted string/ },
    { text: '{"a": "unclosed}', reason: /string is never closed/ },
    { text: '{"a": 1} trailing', reason: /after the end of the document/ },
    { text: '[1, 2', reason: /expected ',' or ']'/ },
  ];
  for (const item of cases) {
    const found = findJsonSyntaxError(item.text);
    assert.ok(found, `expected a fault for ${item.text}`);
    if (found) assert.match(found.reason, item.reason);
  }
});

test('the scanner accepts every shape it should', () => {
  for (const text of ['{}', '[]', '{"a":[1,2,{"b":null}]}', '"x"', '0', '-1.5e3', 'true']) {
    assert.equal(findJsonSyntaxError(text), null, `rejected ${text}`);
  }
});
