// SPDX-License-Identifier: AGPL-3.0-or-later
// pdf-to-word: builds a .docx from the PDF's text layer. A reconstruction, not a
// translation — bold/italic runs, tables, images and layout do not survive, and the UI
// says so before the run.

import { readPdfLines } from '../../lib/pdf-text.ts';
import { wordBlocks, type WordBlock } from './blocks.ts';

export interface WordSide {
  name: string;
  bytes: Uint8Array;
}

export type WordErrorCode =
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'NO_TEXT'
  | 'UNREADABLE_TEXT'
  | 'TOO_MANY_PAGES'
  | 'FAILED';

export type WordResult =
  | { ok: true; bytes: Uint8Array; pageCount: number }
  | { ok: false; code: WordErrorCode; message: string };

/**
 * Writes the blocks into a .docx. `docx` is imported here, not at module top level, so the
 * tool page pays for it only when the user actually converts something.
 */
export async function buildDocx(blocks: WordBlock[]): Promise<Uint8Array> {
  const { Document, HeadingLevel, Packer, Paragraph } = await import('docx');
  const heading = [undefined, HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3] as const;
  const children =
    blocks.length > 0
      ? blocks.map((block) => {
          const style = heading[block.level];
          return style ? new Paragraph({ text: block.text, heading: style }) : new Paragraph({ text: block.text });
        })
      : [new Paragraph({ text: '' })];
  const doc = new Document({ sections: [{ children }] });
  // toArrayBuffer, not toBuffer: a browser has no Buffer, and toBuffer rejects there.
  const buffer = await Packer.toArrayBuffer(doc);
  return new Uint8Array(buffer);
}

export async function pdfToWord(
  input: WordSide,
  onProgress: (done: number, total: number) => void,
): Promise<WordResult> {
  const lines = await readPdfLines(input.name, input.bytes, onProgress);
  if (!lines.ok) {
    return { ok: false, code: lines.code, message: lines.message };
  }

  try {
    const bytes = await buildDocx(wordBlocks(lines.lines));
    return { ok: true, bytes, pageCount: lines.pageCount };
  } catch {
    return {
      ok: false,
      code: 'FAILED',
      message: 'The .docx could not be written. Try a document with fewer pages.',
    };
  }
}
