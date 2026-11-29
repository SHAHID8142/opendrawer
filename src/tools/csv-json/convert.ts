// SPDX-License-Identifier: AGPL-3.0-or-later
// csv-json: the two conversions between a CSV table and JSON records. The reader and the
// quoting rules live in src/lib/csv.ts so the spreadsheet tools share them.

import { DELIMITERS, MAX_TABLE_CHARS, parseCsv, quoteCsvCell, type Delimiter, type TableWarning } from '../../lib/csv.ts';

export { DELIMITERS, parseCsv, MAX_TABLE_CHARS };
export type { Delimiter, TableWarning };

export type CsvResult =
  | { ok: true; text: string; rows: number; columns: number; warnings: TableWarning[] }
  | { ok: false; message: string };

/** CSV → JSON. With a header row the output is an array of objects, otherwise arrays. */
export function csvToJson(text: string, options: { delimiter: Delimiter; header: boolean }): CsvResult {
  if (text.trim() === '') return { ok: false, message: 'Paste CSV or open a .csv file first.' };
  if (text.length > MAX_TABLE_CHARS) {
    return {
      ok: false,
      message: `That file is ${text.length.toLocaleString('en-US')} characters. The reader stops at ${MAX_TABLE_CHARS.toLocaleString('en-US')}.`,
    };
  }
  const rows = parseCsv(text, DELIMITERS[options.delimiter]);
  if (rows.length === 0) return { ok: false, message: 'No rows were found in that CSV.' };

  const warnings: TableWarning[] = [];
  const width = rows[0]?.length ?? 0;
  if (!options.header) {
    rows.forEach((row, index) => {
      if (row.length !== width) warnings.push({ line: index + 1, cells: row.length, expected: width });
    });
    return { ok: true, text: JSON.stringify(rows, null, 2), rows: rows.length, columns: width, warnings };
  }

  const header = rows[0] ?? [];
  const records = rows.slice(1).map((row, index) => {
    if (row.length !== header.length) warnings.push({ line: index + 2, cells: row.length, expected: header.length });
    const record: Record<string, string> = {};
    header.forEach((key, column) => {
      record[key] = row[column] ?? '';
    });
    return record;
  });
  return { ok: true, text: JSON.stringify(records, null, 2), rows: records.length, columns: header.length, warnings };
}

/** JSON → CSV. Accepts an array of objects, an array of arrays or one object. */
export function jsonToCsv(text: string, options: { delimiter: Delimiter }): CsvResult {
  if (text.trim() === '') return { ok: false, message: 'Paste JSON or open a .json file first.' };
  if (text.length > MAX_TABLE_CHARS) {
    return {
      ok: false,
      message: `That file is ${text.length.toLocaleString('en-US')} characters. The writer stops at ${MAX_TABLE_CHARS.toLocaleString('en-US')}.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: 'That is not valid JSON. Format it first, then convert.' };
  }

  const list: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
  if (list.length === 0) return { ok: false, message: 'That JSON is an empty array, so there is nothing to write.' };

  const separator = DELIMITERS[options.delimiter];
  const rows: string[][] = [];
  let columns = 0;

  if (list.every((item) => Array.isArray(item))) {
    for (const item of list as unknown[][]) rows.push(item.map((cell) => scalar(cell)));
    columns = rows.reduce((max, row) => Math.max(max, row.length), 0);
    rows.forEach((row) => {
      while (row.length < columns) row.push('');
    });
  } else if (list.every((item) => item !== null && typeof item === 'object' && !Array.isArray(item))) {
    // Union of keys in first-seen order: one record may add a column the first one lacked.
    const keys: string[] = [];
    for (const item of list as Record<string, unknown>[]) {
      for (const key of Object.keys(item)) if (!keys.includes(key)) keys.push(key);
    }
    columns = keys.length;
    rows.push(keys);
    for (const item of list as Record<string, unknown>[]) {
      rows.push(keys.map((key) => scalar(item[key])));
    }
  } else {
    return {
      ok: false,
      message: 'CSV needs an array of objects, an array of arrays, or one object. A list of plain values is not a table.',
    };
  }

  const text_ = rows.map((row) => row.map((cell) => quoteCsvCell(cell, separator)).join(separator)).join('\n');
  return { ok: true, text: text_, rows: rows.length, columns, warnings: [] };
}

/** Cells are strings in CSV; nested objects and arrays are written as compact JSON. */
function scalar(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}
