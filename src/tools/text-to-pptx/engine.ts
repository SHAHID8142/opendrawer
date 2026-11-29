// SPDX-License-Identifier: AGPL-3.0-or-later
// text-to-pptx: an outline becomes a deck, one heading per slide. pptxgenjs is imported on
// demand, so the page pays for it only when someone actually makes slides.

import { slidesFromOutline } from '../../lib/pptx-text.ts';

export type TextToPptxResult = { ok: true; bytes: Uint8Array; slides: number } | { ok: false; message: string };

export interface PptxOptions {
  title: string;
  /** 16:9 is what most projectors and meeting tools expect. */
  wide: boolean;
}

export async function textToPptx(text: string, options: PptxOptions): Promise<TextToPptxResult> {
  if (text.trim() === '') return { ok: false, message: 'Paste an outline first: one # heading per slide, bullets under it.' };
  const slides = slidesFromOutline(text);
  if (slides.length === 0) return { ok: false, message: 'No slides were found in that outline.' };

  const module = await import('pptxgenjs');
  const PptxGenJS = (module.default ?? module) as new () => {
    layout: string;
    author: string;
    title: string;
    addSlide: () => {
      addText: (text: string | { text: string; options?: Record<string, unknown> }[], options: Record<string, unknown>) => void;
      background?: { color: string };
    };
    write: (options: { outputType: 'arraybuffer' }) => Promise<ArrayBuffer | Blob | string>;
  };

  const deck = new PptxGenJS();
  deck.layout = options.wide ? 'LAYOUT_16x9' : 'LAYOUT_4x3';
  deck.title = options.title.trim() || 'Slides';
  deck.author = 'OpenDrawer';

  for (const slide of slides) {
    const page = deck.addSlide();
    if (slide.title !== '') {
      page.addText(slide.title, { x: 0.5, y: 0.45, w: 9, h: 1.1, fontSize: 32, bold: true, color: '111827' });
    }
    if (slide.bullets.length > 0) {
      page.addText(
        slide.bullets.map((line) => ({ text: line, options: { bullet: true, breakLine: true } })),
        { x: 0.6, y: 1.7, w: 8.8, h: 4.4, fontSize: 18, color: '1f2937', lineSpacingMultiple: 1.2 },
      );
    }
  }

  const output = await deck.write({ outputType: 'arraybuffer' });
  const bytes =
    output instanceof ArrayBuffer
      ? new Uint8Array(output)
      : output instanceof Blob
        ? new Uint8Array(await output.arrayBuffer())
        : new TextEncoder().encode(String(output));
  if (bytes.length === 0) return { ok: false, message: 'The presentation came out empty. Try a shorter outline.' };
  return { ok: true, bytes, slides: slides.length };
}
