// SPDX-License-Identifier: AGPL-3.0-or-later
// Plain-text and simple-Markdown layout for text-to-pdf: block parsing and line wrapping.
// Pure, so node --test covers the edges without a browser.

export interface TextBlock {
  kind: 'heading1' | 'heading2' | 'heading3' | 'bullet' | 'paragraph';
  /** Already unwrapped source lines of the block. */
  lines: string[];
}

export const PAGE_WIDTH_PT = 595.28;
export const PAGE_HEIGHT_PT = 841.89;
export const MARGIN_PT = 56;
export const BASE_SIZE_PT = 11;
export const LEADING = 1.4;
export const MAX_INPUT_CHARS = 200_000;

/** Splits text into Markdown-ish blocks: #/##/### headings, - or * bullets, paragraphs. */
export function parseBlocks(text: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  let current: TextBlock | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    if (heading) {
      current = null;
      const level = heading[1]?.length ?? 1;
      blocks.push({
        kind: level === 1 ? 'heading1' : level === 2 ? 'heading2' : 'heading3',
        lines: [(heading[2] ?? '').trim()],
      });
    } else if (bullet) {
      if (current?.kind !== 'bullet') {
        current = { kind: 'bullet', lines: [] };
        blocks.push(current);
      }
      current.lines.push((bullet[1] ?? '').trim());
    } else if (line.trim() === '') {
      current = null;
    } else {
      if (current?.kind !== 'paragraph') {
        current = { kind: 'paragraph', lines: [] };
        blocks.push(current);
      }
      current.lines.push(line);
    }
  }
  return blocks;
}

/** Greedy word wrap; a single word wider than the column is kept whole and flagged. */
export function wrapLine(line: string, maxWidth: number, measure: (text: string) => number): { lines: string[]; overflow: boolean } {
  const words = line.split(/\s+/).filter((word) => word !== '');
  const wrapped: string[] = [];
  let current = '';
  let overflow = false;
  for (const word of words) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (measure(candidate) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current !== '') wrapped.push(current);
    if (measure(word) > maxWidth) {
      // One word alone is too wide: keep it whole on its own line, flagged as overflowing.
      wrapped.push(word);
      overflow = true;
      current = '';
      continue;
    }
    current = word;
  }
  if (current !== '') wrapped.push(current);
  if (wrapped.length === 0) wrapped.push('');
  return { lines: wrapped, overflow };
}

export interface LaidLine {
  text: string;
  /** Font size in points. */
  size: number;
  /** Headings draw in the bold font. */
  bold: boolean;
  /** Extra space before this line, in points. */
  spaceBefore: number;
}

/** Turns parsed blocks into positioned lines for a fixed page width. */
export function layoutLines(blocks: TextBlock[], measure: (text: string, size: number, bold: boolean) => number): { lines: LaidLine[]; overflow: boolean } {
  const columnWidth = PAGE_WIDTH_PT - MARGIN_PT * 2;
  const lines: LaidLine[] = [];
  let overflow = false;
  const push = (text: string, size: number, kind: TextBlock['kind'], spaceBefore: number, bold: boolean) => {
    const wrapped = wrapLine(text, columnWidth, (sample) => measure(sample, size, bold));
    overflow = overflow || wrapped.overflow;
    for (const [index, part] of wrapped.lines.entries()) {
      lines.push({ text: part, size, bold, spaceBefore: index === 0 ? spaceBefore : 0 });
    }
  };
  for (const block of blocks) {
    switch (block.kind) {
      case 'heading1':
        push(block.lines[0] ?? '', BASE_SIZE_PT * 1.8, 'heading1', 18, true);
        break;
      case 'heading2':
        push(block.lines[0] ?? '', BASE_SIZE_PT * 1.45, 'heading2', 14, true);
        break;
      case 'heading3':
        push(block.lines[0] ?? '', BASE_SIZE_PT * 1.2, 'heading3', 12, true);
        break;
      case 'bullet':
        push(`•  ${block.lines[0] ?? ''}`, BASE_SIZE_PT, 'bullet', 4, false);
        for (const extra of block.lines.slice(1)) push(`   ${extra}`, BASE_SIZE_PT, 'bullet', 0, false);
        break;
      case 'paragraph':
        push(block.lines.join(' '), BASE_SIZE_PT, 'paragraph', 8, false);
        break;
    }
  }
  return { lines, overflow };
}
