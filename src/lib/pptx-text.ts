// SPDX-License-Identifier: AGPL-3.0-or-later
// Reading .pptx slides in presentation order: each slide's paragraphs and their indent
// level. Nothing is rendered; this is the text a person wrote.

import { attributesOf, runText } from './ooxml.ts';
import { entryNamed, unzip } from './zip-archive.ts';

export interface SlideLine {
  text: string;
  /** 0 for the title, 1 for bullets, 2+ for deeper indents. */
  level: number;
}

export interface Slide {
  number: number;
  lines: SlideLine[];
}

export type PptxOutcome = { ok: true; slides: Slide[] } | { ok: false; message: string };

/** Slide files in the order presentation.xml lists them, falling back to their number. */
function slideOrder(entries: { name: string; bytes: Uint8Array }[]): string[] {
  const presentation = entryNamed(entries, 'ppt/presentation.xml');
  const rels = entryNamed(entries, 'ppt/_rels/presentation.xml.rels');
  const slideFiles = entries
    .map((entry) => entry.name)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name));

  if (presentation && rels) {
    const relXml = new TextDecoder().decode(rels.bytes);
    const byId = new Map<string, string>();
    for (const match of relXml.matchAll(/<Relationship\b[^>]*>/g)) {
      const attributes = attributesOf(match[0]);
      const target = attributes.Target ?? '';
      if (!target.includes('slides/slide')) continue;
      byId.set(attributes.Id ?? '', `ppt/${target.replace(/^\.\.\//, '').replace(/^\//, '')}`);
    }
    const orderXml = new TextDecoder().decode(presentation.bytes);
    const ordered: string[] = [];
    for (const match of orderXml.matchAll(/<p:sldId\b[^>]*>/g)) {
      const target = byId.get(attributesOf(match[0])['r:id'] ?? '');
      if (target && slideFiles.includes(target)) ordered.push(target);
    }
    if (ordered.length > 0) return ordered;
  }
  return slideFiles.sort((a, b) => Number(/(\d+)/.exec(a)?.[1] ?? 0) - Number(/(\d+)/.exec(b)?.[1] ?? 0));
}

export async function readPptx(bytes: Uint8Array): Promise<PptxOutcome> {
  let entries;
  try {
    entries = await unzip(bytes);
  } catch {
    return { ok: false, message: 'That file is not a .pptx presentation. Older .ppt files are not supported.' };
  }
  const order = slideOrder(entries);
  if (order.length === 0) return { ok: false, message: 'No slides were found in that presentation.' };

  const slides: Slide[] = [];
  for (const [index, name] of order.entries()) {
    const entry = entryNamed(entries, name);
    if (!entry) continue;
    const xml = new TextDecoder().decode(entry.bytes);
    const lines: SlideLine[] = [];
    for (const match of xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)) {
      const body = match[1] ?? '';
      const text = runText(body).replace(/\s+/g, ' ').trim();
      if (text === '') continue;
      const indent = /<a:pPr\b[^>]*\blvl="(\d+)"/.exec(body)?.[1];
      lines.push({ text, level: indent ? Number(indent) + 1 : 0 });
    }
    if (lines.length > 0) slides.push({ number: index + 1, lines });
  }

  if (slides.length === 0) return { ok: false, message: 'That presentation has no text this reader can find.' };
  return { ok: true, slides };
}

/** Markdown with one section per slide. */
export function pptxToMarkdown(slides: Slide[]): string {
  return slides
    .map((slide) => {
      const [title, ...rest] = slide.lines;
      const body = rest.map((line) => `${'  '.repeat(Math.max(0, line.level - 1))}- ${line.text}`);
      return [`## Slide ${slide.number}${title ? `: ${title.text}` : ''}`, ...body].join('\n');
    })
    .join('\n\n');
}

export interface OutlineSlide {
  title: string;
  bullets: string[];
}

/**
 * Reads an outline the way a person writes one: a heading line starts a slide, indented or
 * dashed lines under it are its bullets, and a blank line ends the slide.
 */
export function slidesFromOutline(text: string): OutlineSlide[] {
  const slides: OutlineSlide[] = [];
  let current: OutlineSlide | null = null;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (line === '') continue;
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      current = { title: heading[1]!.trim(), bullets: [] };
      slides.push(current);
      continue;
    }
    const bullet = /^(?:[-*+•]|\d+[.)])\s+(.*)$/.exec(line);
    if (bullet) {
      if (!current) {
        current = { title: '', bullets: [] };
        slides.push(current);
      }
      current.bullets.push(bullet[1]!.trim());
      continue;
    }
    if (!current) {
      current = { title: line, bullets: [] };
      slides.push(current);
      continue;
    }
    // A plain line under a title is a bullet, which is how most people write outlines.
    current.bullets.push(line);
  }
  return slides.filter((slide) => slide.title !== '' || slide.bullets.length > 0).slice(0, 200);
}
