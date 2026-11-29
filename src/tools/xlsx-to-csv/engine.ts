// SPDX-License-Identifier: AGPL-3.0-or-later
// xlsx-to-csv: every worksheet out as CSV, one file per sheet. Nothing is evaluated: a
// formula leaves as the value Excel last stored.

import { DELIMITERS, writeCsv, type Delimiter } from '../../lib/csv.ts';
import { readXlsx } from '../../lib/xlsx.ts';

export interface XlsxCsvFile {
  name: string;
  text: string;
}

export type XlsxToCsvResult =
  | { ok: true; files: XlsxCsvFile[]; sheets: number; rows: number }
  | { ok: false; message: string };

export async function xlsxToCsv(bytes: Uint8Array, options: { delimiter: Delimiter }): Promise<XlsxToCsvResult> {
  const workbook = await readXlsx(bytes);
  if (!workbook.ok) return workbook;

  const separator = DELIMITERS[options.delimiter];
  let rows = 0;
  const files = workbook.sheets.map((sheet, index) => {
    rows += sheet.rows.length;
    const safe = sheet.name.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || `sheet-${index + 1}`;
    return { name: `${safe}.csv`, text: writeCsv(sheet.rows, separator) };
  });

  return { ok: true, files, sheets: files.length, rows };
}
