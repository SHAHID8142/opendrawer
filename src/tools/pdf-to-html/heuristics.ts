// SPDX-License-Identifier: AGPL-3.0-or-later
// HTML heuristics over extracted text lines: the same size-based headings as the
// markdown tool, emitted as escaped tags. Pure, so node --test covers the guesses.

import { bodySize } from '../../lib/body-size.ts';
import type { PdfTextLine } from '../../lib/pdf-text.ts';

export { bodySize };

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const BULLET_START = /^[-•*‣▪·]\s+/;
const NUMBERED_START = /^\d{1,3}[.)]\s+/;

/** Full standalone HTML document with simple, print-friendly defaults. */
export function linesToHtml(lines: PdfTextLine[]): string {
  const body = bodySize(lines);
  const out: string[] = [];
  let listOpen = false;
  const closeList = () => {
    if (listOpen) out.push('</ul>');
    listOpen = false;
  };
  for (const line of lines) {
    const text = line.text;
    if (text === '') continue;
    const relative = body > 0 ? line.size / body : 1;
    const escaped = escapeHtml(text);
    if (relative >= 2) {
      closeList();
      out.push(`<h1>${escaped}</h1>`);
    } else if (relative >= 1.5) {
      closeList();
      out.push(`<h2>${escaped}</h2>`);
    } else if (relative >= 1.2) {
      closeList();
      out.push(`<h3>${escaped}</h3>`);
    } else {
      const dashed = BULLET_START.exec(text);
      const numbered = !dashed ? NUMBERED_START.exec(text) : null;
      if (dashed || numbered) {
        if (!listOpen) {
          out.push('<ul>');
          listOpen = true;
        }
        out.push(`<li>${escapeHtml(text.replace(dashed ? BULLET_START : NUMBERED_START, ''))}</li>`);
      } else {
        closeList();
        out.push(`<p>${escaped}</p>`);
      }
    }
  }
  closeList();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Converted document</title>
<style>body{margin:48px auto;max-width:42rem;font-family:sans-serif;line-height:1.5}</style>
</head>
<body>
${out.join('\n')}
</body>
</html>
`;
}
