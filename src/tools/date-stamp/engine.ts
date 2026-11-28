// SPDX-License-Identifier: AGPL-3.0-or-later
// Stamps a date line chosen by the user onto selected pages. The date comes from this
// device, so it is a label, not a trusted timestamp — the UI says so.

import { PDFDocument } from 'pdf-lib';
import { looksLikePdf } from '../../lib/pdf.ts';
import {
  MAX_STAMP_MARGIN_MM,
  MAX_STAMP_SIZE_PT,
  MIN_STAMP_SIZE_PT,
  STAMP_MM_TO_PT,
  nonLatinSample,
  stampText,
  type TextPlacement,
} from '../../lib/text-stamp.ts';

export type DateStyle = 'iso' | 'slash' | 'long';

export interface DateStampFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface DateStampOptions {
  /** ISO calendar date, `YYYY-MM-DD`. */
  date: string;
  style: DateStyle;
  placement: TextPlacement;
  sizePt: number;
  marginMm: number;
  pages: number[];
}

export type DateStampErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'INVALID_DATE'
  | 'EMPTY'
  | 'PAGE_OUT_OF_RANGE'
  | 'INVALID_OPTIONS'
  | 'FAILED';

export type DateStampResult =
  | { ok: true; bytes: Uint8Array; placed: number; overflowPages: number; label: string }
  | { ok: false; code: DateStampErrorCode; message: string };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Renders the chosen calendar date in the chosen style; null when the date is not real. */
export function formatDate(iso: string, style: DateStyle): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  if (style === 'slash') return `${dd}/${mm}/${year}`;
  if (style === 'long') return `${dd} ${MONTHS[month - 1]} ${year}`;
  return `${year}-${mm}-${dd}`;
}

function failure(code: DateStampErrorCode, message: string): DateStampResult {
  return { ok: false, code, message };
}

export async function addDateStamp(
  input: DateStampFileInput,
  options: DateStampOptions,
): Promise<DateStampResult> {
  const label = formatDate(options.date, options.style);
  if (label === null) {
    return failure('INVALID_DATE', 'Pick a real calendar date.');
  }
  if (options.pages.length === 0) {
    return failure('EMPTY', 'Select at least one page to stamp.');
  }
  const offenders = nonLatinSample(label);
  if (offenders.length > 0) {
    return failure('INVALID_DATE', `The date contains characters the font cannot place: ${offenders.join(' ')}`);
  }
  if (
    !Number.isFinite(options.sizePt) ||
    options.sizePt < MIN_STAMP_SIZE_PT ||
    options.sizePt > MAX_STAMP_SIZE_PT ||
    !Number.isFinite(options.marginMm) ||
    options.marginMm < 0 ||
    options.marginMm > MAX_STAMP_MARGIN_MM
  ) {
    return failure(
      'INVALID_OPTIONS',
      `Choose a size between ${MIN_STAMP_SIZE_PT} and ${MAX_STAMP_SIZE_PT} points and a margin up to ${MAX_STAMP_MARGIN_MM} mm.`,
    );
  }
  if (!looksLikePdf(input.bytes)) {
    return failure('NOT_PDF', `"${input.name}" is not a PDF file.`);
  }

  let pdf;
  try {
    pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return failure(
        'ENCRYPTED',
        `"${input.name}" is password protected. Remove the password first, then stamp the date.`,
      );
    }
    return failure(
      'CORRUPT',
      `"${input.name}" could not be read. The file may be damaged or incomplete.`,
    );
  }

  const pageCount = pdf.getPageCount();
  const unique = [...new Set(options.pages)];
  for (const pageNumber of unique) {
    if (pageNumber < 1 || pageNumber > pageCount) {
      return failure(
        'PAGE_OUT_OF_RANGE',
        `Page ${pageNumber} does not exist: this document has ${pageCount} page${pageCount === 1 ? '' : 's'}.`,
      );
    }
  }

  try {
    const overflowPages = await stampText({
      pdf,
      text: label,
      sizePt: options.sizePt,
      marginPt: options.marginMm * STAMP_MM_TO_PT,
      pages: unique,
      placement: options.placement,
    });
    return { ok: true, bytes: await pdf.save(), placed: unique.length, overflowPages, label };
  } catch {
    return failure('FAILED', 'The date could not be written. Try a smaller size.');
  }
}
