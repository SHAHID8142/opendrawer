// SPDX-License-Identifier: AGPL-3.0-or-later
// Reading and writing .xlsx: real OOXML in a ZIP, not a CSV with a different extension.
// Written by hand so the package stays small; verified against an independent reader.

import { attributesOf, columnIndex, columnName, decodeXml, escapeXml, runText } from './ooxml.ts';
import { entryNamed, unzip, zipBytes } from './zip-archive.ts';

export interface Sheet {
  name: string;
  rows: string[][];
}

export const MAX_SHEETS = 20;
export const MAX_ROWS = 20_000;
export const MAX_COLUMNS = 200;

function contentTypes(sheetCount: number): string {
  const overrides = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${overrides}
</Types>`;
}

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="1"><fill><patternFill patternType="none"/></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>
</styleSheet>`;

/** A cell is a number only when it is a plain decimal that Excel will not misread. */
function numberValue(value: string): number | null {
  if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) return null;
  if (value.replace('-', '').length > 15) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function sheetXml(rows: string[][]): string {
  const body = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, column) => {
          if (value === '') return '';
          const reference = `${columnName(column)}${rowIndex + 1}`;
          const numeric = numberValue(value);
          if (numeric !== null) return `<c r="${reference}"><v>${numeric}</v></c>`;
          return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
        })
        .join('');
      return cells === '' ? '' : `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

/** Builds a workbook. Sheet names are sanitised the way Excel requires. */
export function writeXlsx(sheets: Sheet[]): Uint8Array {
  const clean = sheets.slice(0, MAX_SHEETS).map((sheet, index) => ({
    name: sanitiseSheetName(sheet.name, index),
    rows: sheet.rows.slice(0, MAX_ROWS).map((row) => row.slice(0, MAX_COLUMNS)),
  }));
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${clean
    .map((sheet, index) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
    .join('')}</sheets></workbook>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${clean
    .map(
      (_, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
    )
    .join('')}<Relationship Id="rId${clean.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  return zipBytes([
    { name: '[Content_Types].xml', bytes: new TextEncoder().encode(contentTypes(clean.length)) },
    { name: '_rels/.rels', bytes: new TextEncoder().encode(ROOT_RELS) },
    { name: 'xl/workbook.xml', bytes: new TextEncoder().encode(workbook) },
    { name: 'xl/_rels/workbook.xml.rels', bytes: new TextEncoder().encode(rels) },
    { name: 'xl/styles.xml', bytes: new TextEncoder().encode(STYLES) },
    ...clean.map((sheet, index) => ({
      name: `xl/worksheets/sheet${index + 1}.xml`,
      bytes: new TextEncoder().encode(sheetXml(sheet.rows)),
    })),
  ]);
}

/** Excel forbids : \ / ? * [ ], caps names at 31 characters and requires uniqueness. */
export function sanitiseSheetName(name: string, index: number): string {
  const cleaned = name.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31);
  return cleaned === '' ? `Sheet${index + 1}` : cleaned;
}

export type XlsxOutcome = { ok: true; sheets: Sheet[] } | { ok: false; message: string };

/** Reads every worksheet, resolving shared strings and inline strings. */
export async function readXlsx(bytes: Uint8Array): Promise<XlsxOutcome> {
  let entries;
  try {
    entries = await unzip(bytes);
  } catch {
    return { ok: false, message: 'That file is not a valid .xlsx workbook. It may be an older .xls file, which is not supported.' };
  }

  const sharedEntry = entryNamed(entries, 'xl/sharedStrings.xml');
  const shared = sharedEntry
    ? [...new TextDecoder().decode(sharedEntry.bytes).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) => runText(match[1] ?? ''))
    : [];

  const workbookEntry = entryNamed(entries, 'xl/workbook.xml');
  if (!workbookEntry) return { ok: false, message: 'That .xlsx has no workbook part. The file is damaged.' };
  const workbook = new TextDecoder().decode(workbookEntry.bytes);
  const names = [...workbook.matchAll(/<sheet\b[^>]*>/g)].map((match) => attributesOf(match[0]).name ?? 'Sheet');

  const relsEntry = entryNamed(entries, 'xl/_rels/workbook.xml.rels');
  const rels = relsEntry ? new TextDecoder().decode(relsEntry.bytes) : '';
  const targets = [...rels.matchAll(/<Relationship\b[^>]*>/g)]
    .map((match) => attributesOf(match[0]))
    .filter((attributes) => attributes.Type?.endsWith('/worksheet'))
    .map((attributes) => (attributes.Target ?? '').replace(/^\/?xl\//, '').replace(/^\//, ''));

  const sheets: Sheet[] = [];
  for (let index = 0; index < Math.min(names.length, MAX_SHEETS); index += 1) {
    const target = targets[index] ?? `worksheets/sheet${index + 1}.xml`;
    const entry = entryNamed(entries, `xl/${target}`) ?? entryNamed(entries, target);
    if (!entry) continue;
    sheets.push({ name: names[index] ?? `Sheet${index + 1}`, rows: readSheet(new TextDecoder().decode(entry.bytes), shared) });
  }

  if (sheets.length === 0) return { ok: false, message: 'No worksheets were found in that workbook.' };
  return { ok: true, sheets };
}

function readSheet(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    let cursor = 0;
    for (const cellMatch of (rowMatch[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attributes = attributesOf(cellMatch[1] ?? '');
      const body = cellMatch[2] ?? '';
      const column = columnIndex(attributes.r ?? '');
      while (cursor < column) {
        cells.push('');
        cursor += 1;
      }
      cells.push(cellValue(attributes.t, body, shared));
      cursor = column + 1;
    }
    rows.push(cells);
  }
  // Excel stores trailing empty rows and columns; a table with a few thousand blanks is not data.
  while (rows.length > 0 && rows.at(-1)?.every((cell) => cell === '')) rows.pop();
  return rows;
}

function cellValue(type: string | undefined, body: string, shared: string[]): string {
  if (type === 's') {
    const index = Number(/<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '-1');
    return shared[index] ?? '';
  }
  if (type === 'inlineStr') return runText(body);
  if (type === 'str') return decodeXml(/<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '');
  if (type === 'b') return /<v>1<\/v>/.test(body) ? 'TRUE' : 'FALSE';
  return decodeXml(/<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '');
}
