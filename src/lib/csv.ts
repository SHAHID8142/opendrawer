// SPDX-License-Identifier: AGPL-3.0-or-later
// A small RFC 4180 CSV reader, shared by the CSV/JSON converter and the spreadsheet tools.
// Pure, so the quoting rules are unit-tested once for every caller.

export type Delimiter = 'comma' | 'semicolon' | 'tab';

export const DELIMITERS: Record<Delimiter, string> = { comma: ',', semicolon: ';', tab: '\t' };

/** Refuse absurd inputs before they can freeze the tab. */
export const MAX_TABLE_CHARS = 5_000_000;

export interface TableWarning {
  /** 1-based line in the source that did not match the header width. */
  line: number;
  cells: number;
  expected: number;
}

/** Reads CSV into rows of cells, honouring quotes, escaped quotes and CRLF line ends. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let index = 0;

  while (index < source.length) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 2;
          continue;
        }
        quoted = false;
        index += 1;
        continue;
      }
      cell += char;
      index += 1;
      continue;
    }
    if (char === '"' && cell === '') {
      quoted = true;
      index += 1;
      continue;
    }
    if (char === delimiter) {
      row.push(cell);
      cell = '';
      index += 1;
      continue;
    }
    if (char === '\r' && source[index + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      index += 2;
      continue;
    }
    if (char === '\n' || char === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      index += 1;
      continue;
    }
    cell += char;
    index += 1;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  // A trailing newline produces one empty row; it is not data.
  return rows.filter((entry) => !(entry.length === 1 && entry[0] === ''));
}

/** Quotes one cell only when the delimiter, a quote or a line break makes it necessary. */
export function quoteCsvCell(value: string, delimiter: string): string {
  const needsQuotes = value.includes('"') || value.includes(delimiter) || /[\r\n]/.test(value) || value.trim() !== value;
  return needsQuotes ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Rows back to CSV text. */
export function writeCsv(rows: string[][], delimiter: string): string {
  return rows.map((row) => row.map((cell) => quoteCsvCell(cell, delimiter)).join(delimiter)).join('\n');
}
