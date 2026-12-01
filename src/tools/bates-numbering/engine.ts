// SPDX-License-Identifier: AGPL-3.0-or-later
// Bates numbering: one sequential label on every page, composed from prefix, padded
// number and suffix. Drawn with the shared geometry so placement cannot drift.

import { looksLikePdf } from '../../lib/pdf.ts';
import {
  MAX_STAMP_MARGIN_MM,
  STAMP_MM_TO_PT,
  nonLatinSample,
  placeText,
  type TextPlacement,
} from '../../lib/text-stamp.ts';

export interface BatesFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface BatesOptions {
  prefix: string;
  suffix: string;
  /** First number on the first page. */
  start: number;
  /** Zero-padding width of the number, e.g. 6 turns 1 into 000001. */
  digits: number;
  placement: TextPlacement;
  sizePt: number;
  marginMm: number;
}

export type BatesErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'INVALID_OPTIONS'
  | 'FAILED';

export interface BatesResultOk {
  bytes: Uint8Array;
  pages: number;
  firstLabel: string;
  lastLabel: string;
  overflowPages: number;
}

export type BatesResult =
  | { ok: true; bytes: Uint8Array; pages: number; firstLabel: string; lastLabel: string; overflowPages: number }
  | { ok: false; code: BatesErrorCode; message: string };

export const MAX_BATES_PREFIX = 12;
export const MIN_BATES_SIZE_PT = 6;
export const MAX_BATES_SIZE_PT = 24;
export const MAX_BATES_START = 9_999_999;

/** `ABC-000042` from prefix `ABC-`, value 42, six digits and no suffix. */
export function composeBatesLabel(prefix: string, suffix: string, value: number, digits: number): string {
  const number = String(value).padStart(Math.max(1, digits), '0');
  return `${prefix}${number}${suffix}`;
}

function failure(code: BatesErrorCode, message: string): BatesResult {
  return { ok: false, code, message };
}

function latinError(value: string, what: string): string | null {
  if (value.length > MAX_BATES_PREFIX) {
    return `Keep the ${what} under ${MAX_BATES_PREFIX} characters.`;
  }
  const offenders = nonLatinSample(value);
  if (offenders.length > 0) {
    return `The ${what} covers Latin letters only; remove: ${offenders.join(' ')}`;
  }
  return null;
}

export async function addBatesNumbers(
  input: BatesFileInput,
  options: BatesOptions,
): Promise<BatesResult> {
  const prefix = options.prefix.trim();
  const suffix = options.suffix.trim();
  const prefixError = latinError(prefix, 'prefix');
  if (prefixError !== null) return failure('INVALID_OPTIONS', prefixError);
  const suffixError = latinError(suffix, 'suffix');
  if (suffixError !== null) return failure('INVALID_OPTIONS', suffixError);
  if (!Number.isInteger(options.start) || options.start < 1 || options.start > MAX_BATES_START) {
    return failure('INVALID_OPTIONS', `Start at a number between 1 and ${MAX_BATES_START}.`);
  }
  if (!Number.isInteger(options.digits) || options.digits < 1 || options.digits > 9) {
    return failure('INVALID_OPTIONS', 'Zero-pad the number to 1–9 digits.');
  }
  if (
    !Number.isFinite(options.sizePt) ||
    options.sizePt < MIN_BATES_SIZE_PT ||
    options.sizePt > MAX_BATES_SIZE_PT ||
    !Number.isFinite(options.marginMm) ||
    options.marginMm < 0 ||
    options.marginMm > MAX_STAMP_MARGIN_MM
  ) {
    return failure(
      'INVALID_OPTIONS',
      `Choose a size between ${MIN_BATES_SIZE_PT} and ${MAX_BATES_SIZE_PT} points and a margin up to ${MAX_STAMP_MARGIN_MM} mm.`,
    );
  }
  if (!looksLikePdf(input.bytes)) {
    return failure('NOT_PDF', `"${input.name}" is not a PDF file.`);
  }

  // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file is chosen.
  const { grayscale, PDFDocument, StandardFonts } = await import('pdf-lib');

  let pdf;
  try {
    pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return failure(
        'ENCRYPTED',
        `"${input.name}" is password protected. Remove the password first, then number it.`,
      );
    }
    return failure(
      'CORRUPT',
      `"${input.name}" could not be read. The file may be damaged or incomplete.`,
    );
  }

  const pages = pdf.getPages();
  if (pages.length === 0) {
    return failure('CORRUPT', 'This PDF has no pages to number.');
  }

  try {
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const marginPt = options.marginMm * STAMP_MM_TO_PT;
    let overflowPages = 0;
    for (const [index, page] of pages.entries()) {
      const label = composeBatesLabel(prefix, suffix, options.start + index, options.digits);
      const box = page.getCropBox();
      const width = font.widthOfTextAtSize(label, options.sizePt);
      const spot = placeText(box, width, options.sizePt, marginPt, options.placement);
      if (spot.overflows) overflowPages += 1;
      page.drawText(label, { x: spot.x, y: spot.y, size: options.sizePt, font, color: grayscale(0) });
    }
    return {
      ok: true,
      bytes: await pdf.save(),
      pages: pages.length,
      firstLabel: composeBatesLabel(prefix, suffix, options.start, options.digits),
      lastLabel: composeBatesLabel(prefix, suffix, options.start + pages.length - 1, options.digits),
      overflowPages,
    };
  } catch {
    return failure('FAILED', 'The numbers could not be written. Try a smaller size.');
  }
}
