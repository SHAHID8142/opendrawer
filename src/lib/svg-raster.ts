// SPDX-License-Identifier: AGPL-3.0-or-later
// Rasterising an SVG is not a format conversion, it is a document that can carry code. These
// helpers keep that safe: the markup is stripped of scripts, handlers and remote references
// before it ever reaches an <img>, and the size is decided here, not by the file.

export const MAX_SVG_SIDE = 4096;

/** What a browser shows for an SVG that declares no size at all. */
const FALLBACK_SIDE = 512;

export type SvgPrepare = { ok: true; markup: string; width: number; height: number } | { ok: false; message: string };

/** Units we can convert; anything else falls back to the viewBox. */
const UNITS: Record<string, number> = { '': 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };

function lengthOf(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^\s*([\d.]+)\s*([a-z%]*)\s*$/i.exec(value);
  if (!match) return null;
  const size = Number(match[1]);
  const factor = UNITS[(match[2] ?? '').toLowerCase()];
  if (!Number.isFinite(size) || size <= 0 || factor === undefined) return null;
  return size * factor;
}

function attribute(header: string, name: string): string | undefined {
  return new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, 'i').exec(header)?.[1];
}

/** Longest side is capped, so a 200000-unit canvas cannot ask for a gigapixel bitmap. */
function clamp(width: number, height: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= MAX_SVG_SIDE) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const shrink = MAX_SVG_SIDE / longest;
  return { width: Math.max(1, Math.round(width * shrink)), height: Math.max(1, Math.round(height * shrink)) };
}

/** Intrinsic size from width/height, else the viewBox, else a square default. */
function measure(header: string): { width: number; height: number } {
  const box = attribute(header, 'viewBox')?.split(/[\s,]+/).map(Number);
  const boxWidth = box && box.length === 4 && Number.isFinite(box[2]) ? Math.abs(box[2] ?? 0) : 0;
  const boxHeight = box && box.length === 4 && Number.isFinite(box[3]) ? Math.abs(box[3] ?? 0) : 0;
  const width = lengthOf(attribute(header, 'width')) ?? boxWidth ?? 0;
  const height = lengthOf(attribute(header, 'height')) ?? boxHeight ?? 0;
  if (width > 0 && height > 0) return clamp(width, height);
  if (width > 0) return clamp(width, width);
  if (height > 0) return clamp(height, height);
  if (boxWidth > 0 && boxHeight > 0) return clamp(boxWidth, boxHeight);
  return { width: FALLBACK_SIDE, height: FALLBACK_SIDE };
}

/** Removes scripts, inline handlers and any reference that is not local or inlined. */
function stripActive(markup: string): string {
  return markup
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*"(?!#|data:)[^"]*"/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*'(?!#|data:)[^']*'/gi, '');
}

/**
 * Returns markup an <img> can load, sized by the rules above. The root tag is rebuilt rather
 * than patched, so a file cannot smuggle in a second width, height or xmlns.
 */
export function prepareSvgMarkup(source: string): SvgPrepare {
  const text = source.replace(/^\uFEFF/, '').replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const start = text.indexOf('<svg');
  if (start < 0) return { ok: false, message: 'That file has no <svg> element, so it is not a drawing.' };
  const headerEnd = text.indexOf('>', start);
  if (headerEnd < 0) return { ok: false, message: 'That SVG is truncated before its first element closed.' };

  const header = text.slice(start, headerEnd);
  const body = text.slice(headerEnd + 1);
  if (!/<\/svg\s*>/i.test(body)) return { ok: false, message: 'That SVG has no closing </svg> tag, so it is incomplete.' };

  const { width, height } = measure(header);
  const rest = stripActive(header.slice(4))
    .replace(/\swidth\s*=\s*"[^"]*"/i, '')
    .replace(/\sheight\s*=\s*"[^"]*"/i, '')
    .replace(/\sxmlns(?::\w+)?\s*=\s*"[^"]*"/gi, '');
  const box = /\sviewBox\s*=/i.test(rest) ? '' : ` viewBox="0 0 ${width} ${height}"`;
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"${box}${rest}>${stripActive(body)}`;
  return { ok: true, markup, width, height };
}
