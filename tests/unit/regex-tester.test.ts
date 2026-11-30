// SPDX-License-Identifier: AGPL-3.0-or-later
// Unit tests for regex-tester: compilation errors as values, match rows, groups and replacements.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_MATCHES,
  compile,
  expandBackreferences,
  findMatches,
  flagsToString,
  replaceAll,
  type Flags,
} from '../../src/tools/regex-tester/pattern.ts';

const flags = (over: Partial<Flags> = {}): Flags => ({ g: true, i: false, m: false, s: false, u: false, ...over });

test('flags are written in the order the engine expects', () => {
  assert.equal(flagsToString(flags()), 'g');
  assert.equal(flagsToString({ g: true, i: true, m: true, s: true, u: true }), 'gimsu');
  assert.equal(flagsToString({ g: false, i: false, m: false, s: false, u: false }), '');
});

test('a broken pattern is reported as a value, not thrown', () => {
  const result = compile('(unclosed', flags());
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.message, /group|parenthes|unterminated|Invalid/i);
    assert.doesNotMatch(result.message, /^Invalid regular expression:/);
  }
});

test('an empty pattern says what to do instead of showing engine noise', () => {
  const result = compile('', flags());
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.message, /Type a pattern/);
});

test('matches carry their line and their groups', () => {
  const text = 'first 2024-05-11\nsecond 2024-06-02\nnothing here';
  const result = findMatches('(\\d{4})-(\\d{2})-(\\d{2})', text, flags());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows.length, 2);
  assert.deepEqual(result.rows.map((row) => row.line), [1, 2]);
  assert.equal(result.rows[1]?.text, '2024-06-02');
  assert.deepEqual(result.rows[1]?.groups.map((group) => group.value), ['2024', '06', '02']);
});

test('without the global flag only the first match is listed', () => {
  const result = findMatches('a', 'aaa', flags({ g: false }));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0]?.index, 0);
});

test('the ignore-case flag is honoured', () => {
  const plain = findMatches('draft', 'DRAFT', flags());
  assert.equal(plain.ok, true);
  if (plain.ok) assert.equal(plain.rows.length, 0);

  const loose = findMatches('draft', 'DRAFT', flags({ i: true }));
  assert.equal(loose.ok, true);
  if (loose.ok) assert.equal(loose.rows.length, 1);
});

test('too many matches are capped and flagged as truncated', () => {
  const result = findMatches('a', 'a'.repeat(MAX_MATCHES + 25), flags());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows.length, MAX_MATCHES);
  assert.equal(result.truncated, true);
});

test('an empty text and an oversized text are refused with a reason', () => {
  const empty = findMatches('a', '', flags());
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.message, /Paste or type/);

  const huge = findMatches('a', 'a'.repeat(1_000_001), flags());
  assert.equal(huge.ok, false);
  if (!huge.ok) assert.match(huge.message, /longer than/);
});

test('replacements expand $1, $& and $$', () => {
  const result = replaceAll('(\\d{4})-(\\d{2})-(\\d{2})', 'on 2024-05-11', flags(), '$3/$2/$1');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.text, 'on 11/05/2024');
  assert.equal(result.count, 1);

  assert.equal(expandBackreferences('[$&]', 'x', []), '[x]');
  assert.equal(expandBackreferences('$$5', 'x', ['y']), '$5');
  // $12 with only two groups is group 1 followed by a literal '2', as the engine itself reads it.
  assert.equal(expandBackreferences('$12', 'x', ['a', 'b']), 'a2');
});

test('a replacement that names a missing group leaves it as written', () => {
  const result = replaceAll('(a)', 'a', flags(), '$2');
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.text, '$2');
});
