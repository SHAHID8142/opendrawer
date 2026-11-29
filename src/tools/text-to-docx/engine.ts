// SPDX-License-Identifier: AGPL-3.0-or-later
// text-to-docx: writes a real Word document from plain text or a simple Markdown outline.
// Headings and bullets only; nothing is laid out beyond the defaults.

import { paragraphsFromText } from '../../lib/docx-text.ts';

export type TextToDocxResult = { ok: true; bytes: Uint8Array; paragraphs: number } | { ok: false; message: string };

const MAX_PARAGRAPHS = 5000;

export async function textToDocx(text: string, options: { title?: string } = {}): Promise<TextToDocxResult> {
  if (text.trim() === '') return { ok: false, message: 'Paste some text first.' };
  const paragraphs = paragraphsFromText(text).slice(0, MAX_PARAGRAPHS);
  if (paragraphs.length === 0) return { ok: false, message: 'No paragraphs were found in that text.' };

  const { Document, HeadingLevel, Packer, Paragraph } = await import('docx');
  const heading = [undefined, HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6] as const;
  const children = [
    ...(options.title && options.title.trim() !== ''
      ? [new Paragraph({ text: options.title.trim(), heading: HeadingLevel.TITLE })]
      : []),
    ...paragraphs.map((paragraph) => {
      const style = heading[Math.min(6, paragraph.level)];
      return style ? new Paragraph({ text: paragraph.text, heading: style }) : new Paragraph({ text: paragraph.text });
    }),
  ];

  const document = new Document({ sections: [{ children }] });
  // toArrayBuffer, not toBuffer: a browser has no Buffer.
  const buffer = await Packer.toArrayBuffer(document);
  return { ok: true, bytes: new Uint8Array(buffer), paragraphs: paragraphs.length };
}
