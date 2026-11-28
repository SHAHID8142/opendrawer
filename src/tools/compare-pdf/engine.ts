// SPDX-License-Identifier: AGPL-3.0-or-later
// compare-pdf: reads the text of two PDFs (browser-only) and diffs them line by line.
// The pure half, diffPdfTexts, runs in Node tests; only reading needs a browser.

import {
  diffLines,
  MAX_LINES,
  type DiffOptions,
  type DiffSummary,
} from '../../lib/diff-lines.ts';
import { readPdfText } from '../../lib/pdf-text.ts';

export interface CompareSide {
  name: string;
  bytes: Uint8Array;
}

export interface CompareOptions extends DiffOptions {}

export type CompareErrorCode =
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'NO_TEXT'
  | 'UNREADABLE_TEXT'
  | 'TOO_MANY_PAGES'
  | 'TOO_MANY_LINES'
  | 'FAILED';

export type CompareResult =
  | { ok: true; diff: DiffSummary; leftPages: number; rightPages: number }
  | { ok: false; code: CompareErrorCode; message: string };

/** The pure half: diff two extracted texts with the shared line limits. */
export function diffPdfTexts(
  leftName: string,
  rightName: string,
  leftText: string,
  rightText: string,
  options: CompareOptions,
): CompareResult {
  if (leftText.length > MAX_LINES * 200 || rightText.length > MAX_LINES * 200) {
    return {
      ok: false,
      code: 'TOO_MANY_LINES',
      message: `Each file is limited to about ${MAX_LINES} lines of text. Split the files and compare the parts.`,
    };
  }
  const diff = diffLines(leftText, rightText, options);
  if (!diff.ok) {
    return { ok: false, code: 'TOO_MANY_LINES', message: diff.message };
  }
  return { ok: true, diff: diff.diff, leftPages: 0, rightPages: 0 };
}

/** The browser half: extract both texts, then hand them to the pure half. */
export async function comparePdfs(
  left: CompareSide,
  right: CompareSide,
  options: CompareOptions,
  onProgress: (side: 'left' | 'right', done: number, total: number) => void,
): Promise<CompareResult> {
  const leftText = await readPdfText(left.name, left.bytes, (done, total) => onProgress('left', done, total));
  if (!leftText.ok) {
    return { ok: false, code: leftText.code, message: `First file: ${leftText.message}` };
  }
  const rightText = await readPdfText(right.name, right.bytes, (done, total) => onProgress('right', done, total));
  if (!rightText.ok) {
    return { ok: false, code: rightText.code, message: `Second file: ${rightText.message}` };
  }
  const diff = diffPdfTexts(left.name, right.name, leftText.text, rightText.text, options);
  if (!diff.ok) return diff;
  return { ...diff, leftPages: leftText.pageCount, rightPages: rightText.pageCount };
}
