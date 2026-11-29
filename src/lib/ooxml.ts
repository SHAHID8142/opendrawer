// SPDX-License-Identifier: AGPL-3.0-or-later
// Small helpers shared by the Office readers and writers: XML escaping, entity decoding,
// column references and run-text extraction. No DOM, so they run in Node tests.

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCodePoint(Number(digits)))
    .replace(/&amp;/g, '&');
}

/** 0 → A, 25 → Z, 26 → AA. */
export function columnName(index: number): string {
  let name = '';
  let value = index;
  while (value >= 0) {
    name = String.fromCharCode(65 + (value % 26)) + name;
    value = Math.floor(value / 26) - 1;
  }
  return name;
}

/** A1 → 0, AA1 → 26. Returns -1 for anything that is not a cell reference. */
export function columnIndex(reference: string): number {
  const letters = /^([A-Z]+)/i.exec(reference)?.[1];
  if (!letters) return -1;
  let index = 0;
  for (const char of letters.toUpperCase()) index = index * 26 + (char.charCodeAt(0) - 64);
  return index - 1;
}

/** Concatenates every text run in a fragment. Word writes `<w:t>`, PowerPoint writes `<a:t>`. */
export function runText(fragment: string): string {
  const parts = [...fragment.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((match) => decodeXml(match[1] ?? ''));
  return parts.join('');
}

/** All attributes of the first tag matching `name`, as a plain object. */
export function attributesOf(tag: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w:]+)="([^"]*)"/g)) {
    result[match[1]!] = decodeXml(match[2] ?? '');
  }
  return result;
}

/** Paragraph-level split that keeps the surrounding markup available to the caller. */
export function splitParagraphs(xml: string, pattern: RegExp): { open: string; body: string }[] {
  const parts: { open: string; body: string }[] = [];
  for (const match of xml.matchAll(pattern)) {
    parts.push({ open: match[1] ?? '', body: match[2] ?? '' });
  }
  return parts;
}
