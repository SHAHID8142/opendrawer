// SPDX-License-Identifier: AGPL-3.0-or-later
// Markdown heuristics over extracted text lines: font-size headings, bullet shapes.
// Pure, so node --test covers the guesses without a browser.

import { bodySize } from '../../lib/body-size.ts';
import type { PdfTextLine } from '../../lib/pdf-text.ts';

export { bodySize };

export interface MarkdownOptions {
  /** ×1.5 of the body size becomes ##, ×2 becomes #. */
  headingFactor?: number;
}

const BULLET_START = /^[-•*‣▪·]\s+/;
const NUMBERED_START = /^\d{1,3}[.)]\s+/;

function isBullet(text: string): string | null {
  const dashed = BULLET_START.exec(text);
  if (dashed) return text.replace(BULLET_START, '');
  const numbered = NUMBERED_START.exec(text);
  if (numbered) return text.replace(NUMBERED_START, '');
  return null;
}

/**
 * Converts extracted lines to Markdown. Headings are guessed from relative font size,
 * bullets from leading dashes, dots or numbers — everything else stays a plain line.
 */
export function linesToMarkdown(lines: PdfTextLine[], options: MarkdownOptions = {}): string {
  const body = bodySize(lines);
  const factor = options.headingFactor ?? 1;
  const out: string[] = [];
  let previousBlank = true;
  const blankBefore = () => {
    if (!previousBlank) out.push('');
    previousBlank = true;
  };
  for (const line of lines) {
    const text = line.text;
    if (text === '') continue;
    const relative = body > 0 ? line.size / body : 1;
    if (relative >= 2 * factor) {
      blankBefore();
      out.push(`# ${text}`);
      previousBlank = false;
      continue;
    }
    if (relative >= 1.5 * factor) {
      blankBefore();
      out.push(`## ${text}`);
      previousBlank = false;
      continue;
    }
    if (relative >= 1.2 * factor) {
      blankBefore();
      out.push(`### ${text}`);
      previousBlank = false;
      continue;
    }
    const bullet = isBullet(text);
    if (bullet !== null) {
      blankBefore();
      out.push(`- ${bullet}`);
      previousBlank = false;
      continue;
    }
    if (!previousBlank) out.push('');
    out.push(text);
    previousBlank = false;
  }
  return out.join('\n');
}
