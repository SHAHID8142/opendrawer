// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the .xlsx writer and reader: our own round-trip, plus an independent reader
// (SheetJS, dev-only) opening the file as a spreadsheet application would.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';

import { readXlsx, sanitiseSheetName, writeXlsx } from '../../src/lib/xlsx.ts';

const bytesOf = (sheets: { name: string; rows: string[][] }[]): Uint8Array => writeXlsx(sheets);

test('round-trips one sheet with text and numbers', async () => {
  const bytes = bytesOf([{ name: 'Orders', rows: [['name', 'qty'], ['Bolt', '4'], ['Nut', '009']] }]);
  const result = await readXlsx(bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.sheets.length, 1);
  assert.equal(result.sheets[0]?.name, 'Orders');
  assert.deepEqual(result.sheets[0]?.rows, [['name', 'qty'], ['Bolt', '4'], ['Nut', '009']]);
});

test('an independent reader (SheetJS) opens the workbook', () => {
  const workbook = XLSX.read(bytesOf([{ name: 'Orders', rows: [['name', 'qty'], ['Bolt', '4']] }]), { type: 'array' });
  assert.deepEqual(workbook.SheetNames, ['Orders']);
  const rows = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets.Orders!, { header: 1 });
  assert.deepEqual(rows, [['name', 'qty'], ['Bolt', 4]]);
});

test('numbers stay numbers and leading zeros stay text', () => {
  const workbook = XLSX.read(bytesOf([{ name: 'Types', rows: [['12.5', '007', 'plain', '-3']] }]), { type: 'array' });
  const sheet = workbook.Sheets.Types!;
  assert.equal(sheet.A1?.t, 'n');
  assert.equal(sheet.B1?.t, 's');
  assert.equal(sheet.B1?.v, '007');
  assert.equal(sheet.C1?.t, 's');
  assert.equal(sheet.D1?.t, 'n');
});

test('several sheets keep their order and names', async () => {
  const bytes = bytesOf([
    { name: 'First', rows: [['a']] },
    { name: 'Second', rows: [['b'], ['c']] },
  ]);
  const result = await readXlsx(bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(
    result.sheets.map((sheet) => sheet.name),
    ['First', 'Second'],
  );
  assert.deepEqual(result.sheets[1]?.rows, [['b'], ['c']]);
});

test('the independent reader sees both sheets', () => {
  const workbook = XLSX.read(bytesOf([{ name: 'One', rows: [['1']] }, { name: 'Two', rows: [['2']] }]), { type: 'array' });
  assert.deepEqual(workbook.SheetNames, ['One', 'Two']);
});

test('sheet names are sanitised the way Excel requires', () => {
  assert.equal(sanitiseSheetName('a/b:c', 0), 'a b c');
  assert.equal(sanitiseSheetName('x'.repeat(50), 0).length, 31);
  assert.equal(sanitiseSheetName('  ', 2), 'Sheet3');
});

test('empty cells and short rows keep their positions', async () => {
  const result = await readXlsx(bytesOf([{ name: 'Sparse', rows: [['a', '', 'c'], ['d']] }]));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.sheets[0]?.rows, [['a', '', 'c'], ['d']]);
});

test('a file that is not a workbook is refused with a reason', async () => {
  const result = await readXlsx(new TextEncoder().encode('not a zip'));
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /not a valid \.xlsx|xls/);
});
