// SPDX-License-Identifier: AGPL-3.0-or-later
// PDF to Markdown: font-size headings and shape bullets guessed from the text layer.
// Heuristics by nature — the UI says tables, images and inline styles do not survive.

import { readPdfLines } from '../../lib/pdf-text.ts';
import { linesToMarkdown, type MarkdownOptions } from './heuristics.ts';

export interface MarkdownSide {
  name: string;
  bytes: Uint8Array;
}

export type MarkdownErrorCode =
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'NO_TEXT'
  | 'UNREADABLE_TEXT'
  | 'TOO_MANY_PAGES'
  | 'FAILED';

export type MarkdownResult =
  | { ok: true; markdown: string; pageCount: number }
  | { ok: false; code: MarkdownErrorCode; message: string };

export async function pdfToMarkdown(
  input: MarkdownSide,
  options: MarkdownOptions = {},
  onProgress: (done: number, total: number) => void,
): Promise<MarkdownResult> {
  const lines = await readPdfLines(input.name, input.bytes, onProgress);
  if (!lines.ok) {
    return { ok: false, code: lines.code, message: lines.message };
  }
  return { ok: true, markdown: linesToMarkdown(lines.lines, options), pageCount: lines.pageCount };
}
