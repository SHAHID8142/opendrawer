// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the CSV reader/writer: quoting, delimiters, header handling, ragged rows and the
// JSON shapes it refuses to turn into a table.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { csvToJson, jsonToCsv, parseCsv } from '../../src/tools/csv-json/convert.ts';

test('parses quotes, escaped quotes and CRLF', () => {
  const rows = parseCsv('a,b\r\n"x, y","he said ""hi"""\r\n', ',');
  assert.deepEqual(rows, [
    ['a', 'b'],
    ['x, y', 'he said "hi"'],
  ]);
});

test('keeps newlines inside quoted cells', () => {
  const rows = parseCsv('a\n"two\nlines"\n', ',');
  assert.deepEqual(rows, [['a'], ['two\nlines']]);
});

test('CSV to JSON with a header row makes objects', () => {
  const result = csvToJson('name,qty\nBolt,4\nNut,9\n', { delimiter: 'comma', header: true });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows, 2);
  assert.equal(result.columns, 2);
  assert.deepEqual(JSON.parse(result.text), [
    { name: 'Bolt', qty: '4' },
    { name: 'Nut', qty: '9' },
  ]);
});

test('CSV to JSON without headers makes arrays and warns on ragged rows', () => {
  const result = csvToJson('1;2;3\n4;5\n', { delimiter: 'semicolon', header: false });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(JSON.parse(result.text), [
    ['1', '2', '3'],
    ['4', '5'],
  ]);
  assert.equal(result.warnings.length, 1);
  assert.equal(result.warnings[0]?.line, 2);
});

test('a short data row fills missing cells with empty strings', () => {
  const result = csvToJson('a,b\n1\n', { delimiter: 'comma', header: true });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(JSON.parse(result.text), [{ a: '1', b: '' }]);
  assert.equal(result.warnings[0]?.cells, 1);
});

test('JSON objects to CSV uses the union of keys', () => {
  const result = jsonToCsv('[{"a":1},{"a":2,"b":"x,y"}]', { delimiter: 'comma' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.text, 'a,b\n1,\n2,"x,y"');
});

test('JSON arrays to CSV writes rows without a header', () => {
  const result = jsonToCsv('[[1,"two"],[3,4]]', { delimiter: 'tab' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.text, '1\ttwo\n3\t4');
});

test('nested values become compact JSON in one cell', () => {
  const result = jsonToCsv('[{"tags":["a","b"]}]', { delimiter: 'comma' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.text, 'tags\n"[""a"",""b""]"');
});

test('refuses a list of scalars, empty input and broken JSON', () => {
  assert.equal(jsonToCsv('[1,2,3]', { delimiter: 'comma' }).ok, false);
  assert.equal(jsonToCsv('   ', { delimiter: 'comma' }).ok, false);
  assert.equal(jsonToCsv('{oops}', { delimiter: 'comma' }).ok, false);
  assert.equal(csvToJson('  ', { delimiter: 'comma', header: true }).ok, false);
});
