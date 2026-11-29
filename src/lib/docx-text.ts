// SPDX-License-Identifier: AGPL-3.0-or-later
// Reading .docx paragraphs: the text and its heading level, nothing else. Word stores
// letters in runs and paragraphs in styles, so that is what this walks.

import { attributesOf, decodeXml, runText } from './ooxml.ts';
import { entryNamed, unzip } from './zip-archive.ts';

export interface DocxParagraph {
  text: string;
  /** 0 for body text, 1–6 for Heading 1–6. */
  level: number;
}

export type DocxOutcome = { ok: true; paragraphs: DocxParagraph[] } | { ok: false; message: string };

/** "Heading2" and "berschrift2" both mean level 2; "Title" is treated as level 1. */
export function headingLevel(styleId: string): number {
  if (!styleId) return 0;
  if (/^title$/i.test(styleId)) return 1;
  const match = /heading\s*(\d)/i.exec(styleId) ?? /berschrift\s*(\d)/i.exec(styleId);
  return match ? Number(match[1]) : 0;
}

export async function readDocx(bytes: Uint8Array): Promise<DocxOutcome> {
  let entries;
  try {
    entries = await unzip(bytes);
  } catch {
    return { ok: false, message: 'That file is not a .docx document. Older .doc files are not supported.' };
  }
  const document = entryNamed(entries, 'word/document.xml');
  if (!document) return { ok: false, message: 'That .docx has no document part. The file is damaged.' };

  const xml = new TextDecoder().decode(document.bytes);
  const paragraphs: DocxParagraph[] = [];
  for (const match of xml.matchAll(/<w:p\b([^>]*)>([\s\S]*?)<\/w:p>/g)) {
    const body = match[2] ?? '';
    const styleId = /<w:pStyle\b[^>]*>/.exec(body)?.[0] ?? '';
    const text = runText(body).replace(/\s+/g, ' ').trim();
    if (text === '') continue;
    paragraphs.push({ text, level: headingLevel(attributesOf(styleId)['w:val'] ?? attributesOf(styleId).val ?? '') });
  }

  if (paragraphs.length === 0) {
    return { ok: false, message: 'That document has no text this reader can find. It may contain only images.' };
  }
  return { ok: true, paragraphs };
}

/** Plain text with blank lines between paragraphs and # marks for headings. */
export function docxToMarkdown(paragraphs: DocxParagraph[]): string {
  return paragraphs
    .map((paragraph) => (paragraph.level > 0 ? `${'#'.repeat(Math.min(6, paragraph.level))} ${paragraph.text}` : paragraph.text))
    .join('\n\n');
}

/** Markdown-ish reading of a plain-text block, so a .docx and a .md convert alike. */
export function paragraphsFromText(text: string): DocxParagraph[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const paragraphs: DocxParagraph[] = [];
  let buffer: string[] = [];
  const flush = (): void => {
    const joined = buffer.join(' ').trim();
    if (joined !== '') paragraphs.push({ text: joined, level: 0 });
    buffer = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.trim() === '') {
      flush();
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line.trim());
    if (heading) {
      flush();
      paragraphs.push({ text: (heading[2] ?? '').trim(), level: heading[1]!.length });
      continue;
    }
    const bullet = /^[-*+]\s+(.*)$/.exec(line.trim());
    if (bullet) {
      flush();
      paragraphs.push({ text: `• ${(bullet[1] ?? '').trim()}`, level: 0 });
      continue;
    }
    buffer.push(line.trim());
  }
  flush();
  return paragraphs;
}

/** Escapes that the plain-text output needs, so a reader cannot mistake text for markup. */
export function plainText(paragraphs: DocxParagraph[]): string {
  return paragraphs.map((paragraph) => decodeXml(paragraph.text)).join('\n');
}
