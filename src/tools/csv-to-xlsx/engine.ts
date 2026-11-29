// SPDX-License-Identifier: AGPL-3.0-or-later
// csv-to-xlsx: turns a CSV or TSV file into a real workbook, one sheet, with the first row
// kept as plain text so numbers in it are not reformatted.

import { DELIMITERS, parseCsv, type Delimiter } from '../../lib/csv.ts';
import { MAX_ROWS, writeXlsx } from '../../lib/xlsx.ts';

export interface CsvToXlsxOptions {
  delimiter: Delimiter;
  sheetName: string;
}

export type CsvToXlsxResult = { ok: true; bytes: Uint8Array; rows: number; columns: number } | { ok: false; message: string };

export function csvToXlsx(text: string, options: CsvToXlsxOptions): CsvToXlsxResult {
  if (text.trim() === '') return { ok: false, message: 'Paste a table or open a .csv file first.' };
  const rows = parseCsv(text, DELIMITERS[options.delimiter]);
  if (rows.length === 0) return { ok: false, message: 'No rows were found in that file.' };

  const kept = rows.slice(0, MAX_ROWS);
  const columns = kept.reduce((max, row) => Math.max(max, row.length), 0);
  // Pad every row to the widest one so the table has a rectangle of cells.
  const padded = kept.map((row) => {
    const next = [...row];
    while (next.length < columns) next.push('');
    return next;
  });

  const bytes = writeXlsx([{ name: options.sheetName || 'Sheet1', rows: padded }]);
  return { ok: true, bytes, rows: padded.length, columns };
}
