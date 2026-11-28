// SPDX-License-Identifier: AGPL-3.0-or-later
// Markdown heuristics over extracted text lines: font-size headings, bullet shapes.
// Pure, so node --test covers the guesses without a browser.

import type { PdfTextLine } from '../../lib/pdf-text.ts';

export interface MarkdownOptions {
  /** ×1.5 of the body size becomes ##, ×2 becomes #. */
  headingFactor?: number;
}

/** The most common font size on the page set — treated as body text. */
export function bodySize(lines: PdfTextLine[]): number {
  const counts = new Map<number, number>();
  for (const line of lines) {
    const rounded = Math.round(line.size * 2) / 2;
    counts.set(rounded, (counts.get(rounded) ?? 0) + 1);
  }
  // Ties break toward the smaller size: body text is the most common AND the baseline.
  let best = Number.POSITIVE_INFINITY;
  let bestCount = -1;
  for (const [size, count] of counts) {
    if (count > bestCount || (count === bestCount && size < best)) {
      best = size;
      bestCount = count;
    }
  }
  return Number.isFinite(best) ? best : 10;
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
