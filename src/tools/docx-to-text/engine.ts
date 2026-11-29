// SPDX-License-Identifier: AGPL-3.0-or-later
// docx-to-text: the words of a Word document, as plain text or Markdown. Formatting is not
// recreated, and the UI says so.

import { docxToMarkdown, plainText, readDocx } from '../../lib/docx-text.ts';

export type DocxTextFormat = 'markdown' | 'text';

export type DocxTextResult =
  | { ok: true; text: string; paragraphs: number; headings: number }
  | { ok: false; message: string };

export async function docxToText(bytes: Uint8Array, format: DocxTextFormat): Promise<DocxTextResult> {
  const document = await readDocx(bytes);
  if (!document.ok) return document;
  const text = format === 'markdown' ? docxToMarkdown(document.paragraphs) : plainText(document.paragraphs);
  return {
    ok: true,
    text,
    paragraphs: document.paragraphs.length,
    headings: document.paragraphs.filter((paragraph) => paragraph.level > 0).length,
  };
}
