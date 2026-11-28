// SPDX-License-Identifier: AGPL-3.0-or-later
// PDF to HTML: font-size headings, shape bullets, escaped text. Structure is guessed;
// tables, images and inline styles do not survive — the UI says so.

import { readPdfLines } from '../../lib/pdf-text.ts';
import { linesToHtml } from './heuristics.ts';

export interface HtmlSide {
  name: string;
  bytes: Uint8Array;
}

export type HtmlErrorCode =
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'NO_TEXT'
  | 'UNREADABLE_TEXT'
  | 'TOO_MANY_PAGES'
  | 'FAILED';

export type HtmlResult =
  | { ok: true; html: string; pageCount: number }
  | { ok: false; code: HtmlErrorCode; message: string };

export async function pdfToHtml(
  input: HtmlSide,
  onProgress: (done: number, total: number) => void,
): Promise<HtmlResult> {
  const lines = await readPdfLines(input.name, input.bytes, onProgress);
  if (!lines.ok) {
    return { ok: false, code: lines.code, message: lines.message };
  }
  return { ok: true, html: linesToHtml(lines.lines), pageCount: lines.pageCount };
}
