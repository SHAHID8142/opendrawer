// SPDX-License-Identifier: AGPL-3.0-or-later
// Turns plain text or simple Markdown into a paginated PDF with the built-in fonts.
// Basic layout only: headings, bullets, paragraphs — the UI states the limits up front.

import {
  LEADING,
  MARGIN_PT,
  MAX_INPUT_CHARS,
  PAGE_HEIGHT_PT,
  PAGE_WIDTH_PT,
  layoutLines,
  parseBlocks,
} from './layout.ts';

export interface TextToPdfInput {
  name: string;
  text: string;
}

export interface TextDocumentInfo {
  pages: number;
  overflowWords: boolean;
}

export type TextToPdfErrorCode = 'EMPTY' | 'TOO_LONG' | 'INVALID_TEXT' | 'FAILED';

export type TextToPdfResult =
  | { ok: true; bytes: Uint8Array; info: TextDocumentInfo }
  | { ok: false; code: TextToPdfErrorCode; message: string };

function failure(code: TextToPdfErrorCode, message: string): TextToPdfResult {
  return { ok: false, code, message };
}

export async function textToPdf(input: TextToPdfInput): Promise<TextToPdfResult> {
  // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file is chosen.
  const { grayscale, PDFDocument, StandardFonts } = await import('pdf-lib');
  const text = input.text.replace(/\t/g, '  ');
  if (text.trim().length === 0) {
    return failure('EMPTY', 'Type or paste some text first.');
  }
  if (text.length > MAX_INPUT_CHARS) {
    return failure(
      'TOO_LONG',
      `That is ${text.length.toLocaleString('en-GB')} characters. The limit is ${MAX_INPUT_CHARS.toLocaleString('en-GB')}; split the text first.`,
    );
  }
  const offenders: string[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const printableLatin = (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
    if (!printableLatin && char !== '\n' && !offenders.includes(char) && offenders.length < 3) {
      offenders.push(char);
    }
  }
  if (offenders.length > 0) {
    return failure(
      'INVALID_TEXT',
      `The built-in font covers Latin letters only. These characters cannot be placed yet: ${offenders.join(' ')}`,
    );
  }

  try {
    const pdf = await PDFDocument.create();
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const blocks = parseBlocks(text);
    const { lines, overflow } = layoutLines(blocks, (sample, size, isBold) =>
      (isBold ? bold : regular).widthOfTextAtSize(sample, size),
    );

    let page = pdf.addPage([PAGE_WIDTH_PT, PAGE_HEIGHT_PT]);
    let cursorY = PAGE_HEIGHT_PT - MARGIN_PT;
    for (const line of lines) {
      const lineHeight = line.size * LEADING;
      if (cursorY - lineHeight < MARGIN_PT) {
        page = pdf.addPage([PAGE_WIDTH_PT, PAGE_HEIGHT_PT]);
        cursorY = PAGE_HEIGHT_PT - MARGIN_PT;
      }
      cursorY -= lineHeight;
      page.drawText(line.text, {
        x: MARGIN_PT,
        y: cursorY + (lineHeight - line.size) * 0.5,
        size: line.size,
        font: line.bold ? bold : regular,
        color: grayscale(0),
      });
    }
    return {
      ok: true,
      bytes: await pdf.save(),
      info: { pages: pdf.getPageCount(), overflowWords: overflow },
    };
  } catch {
    return failure('FAILED', 'The PDF could not be written. Try shorter text.');
  }
}
