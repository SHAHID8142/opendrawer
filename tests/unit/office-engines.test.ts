// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the Office engines end to end: CSV becomes a workbook an independent reader opens,
// text becomes a .docx and a .pptx that our readers read back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';

import { csvToXlsx } from '../../src/tools/csv-to-xlsx/engine.ts';
import { xlsxToCsv } from '../../src/tools/xlsx-to-csv/engine.ts';
import { textToDocx } from '../../src/tools/text-to-docx/engine.ts';
import { textToPptx } from '../../src/tools/text-to-pptx/engine.ts';
import { docxToText } from '../../src/tools/docx-to-text/engine.ts';

test('CSV becomes a workbook that SheetJS opens with the right cells', () => {
  const result = csvToXlsx('name,qty\nBolt,4\nNut,9\n', { delimiter: 'comma', sheetName: 'Stock' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows, 3);
  assert.equal(result.columns, 2);
  const workbook = XLSX.read(result.bytes, { type: 'array' });
  assert.deepEqual(workbook.SheetNames, ['Stock']);
  assert.deepEqual(XLSX.utils.sheet_to_json(workbook.Sheets.Stock!, { header: 1 }), [
    ['name', 'qty'],
    ['Bolt', 4],
    ['Nut', 9],
  ]);
});

test('a TSV becomes a workbook with the tab delimiter', () => {
  const result = csvToXlsx('a\tb\n1\t2\n', { delimiter: 'tab', sheetName: 'T' });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const workbook = XLSX.read(result.bytes, { type: 'array' });
  assert.deepEqual(XLSX.utils.sheet_to_json(workbook.Sheets.T!, { header: 1 }), [['a', 'b'], [1, 2]]);
});

test('empty CSV input is refused', () => {
  assert.equal(csvToXlsx('   ', { delimiter: 'comma', sheetName: 'x' }).ok, false);
});

test('a workbook becomes one CSV per sheet', async () => {
  const workbook = csvToXlsx('a;b\n1;2\n', { delimiter: 'semicolon', sheetName: 'Data' });
  assert.equal(workbook.ok, true);
  if (!workbook.ok) return;
  const csv = await xlsxToCsv(workbook.bytes, { delimiter: 'semicolon' });
  assert.equal(csv.ok, true);
  if (!csv.ok) return;
  assert.equal(csv.files[0]?.name, 'Data.csv');
  assert.equal(csv.files[0]?.text, 'a;b\n1;2');
});

test('text becomes a .docx with the headings intact', async () => {
  const docx = await textToDocx('# Report\n\nBody line one.\n\n## Part two\n- item\n', { title: 'Report 2026' });
  assert.equal(docx.ok, true);
  if (!docx.ok) return;
  assert.equal(docx.bytes[0], 0x50);
  const text = await docxToText(docx.bytes, 'markdown');
  assert.equal(text.ok, true);
  if (!text.ok) return;
  assert.match(text.text, /^# Report/);
  assert.match(text.text, /## Part two/);
  assert.match(text.text, /Body line one\./);
});

test('an outline becomes a .pptx with one slide per heading', async () => {
  const pptx = await textToPptx('# One\n- a\n- b\n\n# Two\n- c\n', { title: 'Deck', wide: true });
  assert.equal(pptx.ok, true);
  if (!pptx.ok) return;
  assert.equal(pptx.slides, 2);
  const text = await pptxText(pptx.bytes);
  assert.equal(text.ok, true);
  if (!text.ok) return;
  assert.equal(text.slides, 2);
  assert.match(text.text, /One/);
  assert.match(text.text, /c/);
});

test('empty text is refused by both writers', async () => {
  assert.equal((await textToDocx('   ')).ok, false);
  assert.equal((await textToPptx('   ', { title: '', wide: true })).ok, false);
});

/** The pptx reader lives in its own tool; this keeps the import honest and local. */
async function pptxText(bytes: Uint8Array) {
  const module = await import('../../src/tools/pptx-to-text/engine.ts');
  return module.pptxToText(bytes, 'markdown');
}
