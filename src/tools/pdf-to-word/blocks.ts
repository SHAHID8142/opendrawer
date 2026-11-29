// SPDX-License-Identifier: AGPL-3.0-or-later
// Blocks for the Word export: font-size guesses over extracted lines, no PDF or DOM work,
// so node --test covers the heading logic without a browser.

import { bodySize } from '../../lib/body-size.ts';
import type { PdfTextLine } from '../../lib/pdf-text.ts';

/** A paragraph and its guessed heading depth; 0 means ordinary body text. */
export interface WordBlock {
  text: string;
  level: 0 | 1 | 2 | 3;
}

function levelFor(relative: number): WordBlock['level'] {
  if (relative >= 2) return 1;
  if (relative >= 1.5) return 2;
  if (relative >= 1.2) return 3;
  return 0;
}

/** Turns extracted lines into paragraphs, guessing heading depth from relative font size. */
export function wordBlocks(lines: PdfTextLine[]): WordBlock[] {
  const body = bodySize(lines);
  return lines
    .filter((line) => line.text !== '')
    .map((line) => {
      const relative = body > 0 ? line.size / body : 1;
      return { text: line.text, level: levelFor(relative) };
    });
}
