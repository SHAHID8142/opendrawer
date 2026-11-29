// SPDX-License-Identifier: AGPL-3.0-or-later
// pptx-to-text: the words on each slide, in presentation order, as Markdown or plain text.

import { pptxToMarkdown, readPptx, type Slide } from '../../lib/pptx-text.ts';

export type PptxTextFormat = 'markdown' | 'text';

export type PptxTextResult =
  | { ok: true; text: string; slides: number; lines: number }
  | { ok: false; message: string };

function plain(slides: Slide[]): string {
  return slides
    .map((slide) => {
      const body = slide.lines.map((line) => (line.level === 0 ? line.text : `  - ${line.text}`));
      return [`Slide ${slide.number}`, ...body].join('\n');
    })
    .join('\n\n');
}

export async function pptxToText(bytes: Uint8Array, format: PptxTextFormat): Promise<PptxTextResult> {
  const deck = await readPptx(bytes);
  if (!deck.ok) return deck;
  const text = format === 'markdown' ? pptxToMarkdown(deck.slides) : plain(deck.slides);
  return {
    ok: true,
    text,
    slides: deck.slides.length,
    lines: deck.slides.reduce((total, slide) => total + slide.lines.length, 0),
  };
}
