// SPDX-License-Identifier: AGPL-3.0-or-later
// Markdown to HTML with `marked` (MIT), then a deliberate sanitiser: the file may be opened
// somewhere less careful than this tab, so scripts, event handlers and javascript: URLs go.

import { marked } from 'marked';

export type HtmlExport = 'document' | 'fragment';

/** Removes what can execute in a browser, not what merely looks like markup. */
export function sanitiseHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe\s*>/gi, '')
    .replace(/<(object|embed|frame|frameset|applet)[\s\S]*?>/gi, '')
    .replace(/<link\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/\s(href|src)\s*=\s*"(?:\s*javascript:|\s*data:text\/html)[^"]*"/gi, '')
    .replace(/\s(href|src)\s*=\s*'(?:\s*javascript:|\s*data:text\/html)[^']*'/gi, '');
}

export function renderMarkdown(markdown: string): string {
  // `async: false` is the documented way to get a string back from marked 18.
  const rendered = marked.parse(markdown, { async: false, gfm: true, breaks: false });
  return typeof rendered === 'string' ? sanitiseHtml(rendered) : '';
}

/** A single self-contained file: inline CSS, UTF-8, no fonts or scripts from anywhere. */
export function wrapDocument(body: string, title: string): string {
  const safeTitle = title.replace(/[<>&"]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[char] ?? char);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle}</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0 auto; padding: 2rem 1.25rem 4rem; max-width: 46rem; font: 17px/1.65 system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #1f2933; background: #fff; }
  h1, h2, h3, h4 { line-height: 1.25; margin: 2rem 0 0.75rem; }
  h1 { font-size: 2rem; }
  h2 { font-size: 1.5rem; }
  h3 { font-size: 1.2rem; }
  p, ul, ol, blockquote, pre, table { margin: 0 0 1.1rem; }
  a { color: #0b5f7a; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; background: #f1f5f9; padding: 0.1em 0.3em; border-radius: 4px; }
  pre { background: #f1f5f9; padding: 1rem; border-radius: 8px; overflow-x: auto; }
  pre code { background: none; padding: 0; }
  blockquote { border-left: 3px solid #cbd5e1; margin-left: 0; padding-left: 1rem; color: #52606d; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #d9e2ec; padding: 0.5rem 0.75rem; text-align: left; }
  img { max-width: 100%; height: auto; }
  hr { border: 0; border-top: 1px solid #d9e2ec; margin: 2rem 0; }
</style>
</head>
<body>
${body}</body>
</html>
`;
}

export type MarkdownResult = { ok: true; html: string; words: number } | { ok: false; message: string };

export function markdownToHtml(markdown: string, exportAs: HtmlExport, title: string): MarkdownResult {
  if (markdown.trim() === '') return { ok: false, message: 'Paste some Markdown or open a .md file first.' };
  if (markdown.length > 2_000_000) {
    return { ok: false, message: 'That document is over 2 million characters; split it and convert each part.' };
  }
  const body = renderMarkdown(markdown);
  const html = exportAs === 'document' ? wrapDocument(body, title || 'Document') : body;
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return { ok: true, html, words };
}
