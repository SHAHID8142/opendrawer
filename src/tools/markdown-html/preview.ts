// SPDX-License-Identifier: AGPL-3.0-or-later
// The preview frame is a separate sandboxed document, so it carries its own stylesheet. It is
// deliberately not themed from the page: what you see in the preview is what the export looks like.

import { renderMarkdown } from './markdown.ts';

export function previewDocument(markdown: string): string {
  const body = renderMarkdown(markdown);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
    body { margin: 0; padding: 1rem; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #1f2933; background: #fff; }
    h1, h2, h3 { line-height: 1.25; margin: 1.2rem 0 0.6rem; }
    p, ul, ol, blockquote, pre, table { margin: 0 0 0.9rem; }
    a { color: #0b5f7a; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background: #f1f5f9; padding: 0.1em 0.3em; border-radius: 4px; }
    pre { background: #f1f5f9; padding: 0.8rem; border-radius: 8px; overflow-x: auto; }
    blockquote { border-left: 3px solid #cbd5e1; margin-left: 0; padding-left: 1rem; color: #52606d; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #d9e2ec; padding: 0.4rem 0.6rem; text-align: left; }
    img { max-width: 100%; height: auto; }
  </style></head><body>${body}</body></html>`;
}
