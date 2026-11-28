// SPDX-License-Identifier: AGPL-3.0-or-later
// Prepares a local HTML file for printing: strips scripts as defence in depth and wraps
// the markup with print-page styles. The site CSP blocks scripts regardless.

export type PrepareErrorCode = 'EMPTY';

export type PrepareResult =
  | { ok: true; document: string }
  | { ok: false; code: PrepareErrorCode; message: string };

/** Removes <script> blocks, event-handler attributes and javascript: URLs. */
export function stripScripts(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');
}

/** Wraps the cleaned markup with a print page setup: A4, modest margins, UTF-8. */
export function buildPrintableDocument(html: string): PrepareResult {
  const cleaned = stripScripts(html);
  if (cleaned.trim().length === 0) {
    return { ok: false, code: 'EMPTY', message: 'The file has no HTML to print.' };
  }
  const hasFullDocument = /<html[\s>]/i.test(cleaned);
  const printStyle =
    '<style>@page{size:A4;margin:12mm}body{margin:12mm;font-family:sans-serif}</style>';
  const document = hasFullDocument
    ? cleaned.replace(/<head(\s[^>]*)?>/i, (head) => `${head}${printStyle}`)
    : `<!doctype html><html><head><meta charset="utf-8">${printStyle}</head><body>${cleaned}</body></html>`;
  return { ok: true, document };
}
