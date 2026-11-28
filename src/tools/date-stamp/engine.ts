// SPDX-License-Identifier: AGPL-3.0-or-later
// date-stamp: composes the chosen calendar date into a label and stamps it via lib/text-stamp.
// The date comes from this device, so it is a label, not a trusted timestamp — the UI says so.

import {
  stampPdfLine,
  validateLine,
  type StampLineErrorCode,
  type StampLineResult,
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

export type DateStampErrorCode = StampLineErrorCode | 'INVALID_DATE';

export type DateStampResult =
  | (StampLineResult & { ok: true; label: string })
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

export async function addDateStamp(
  input: DateStampFileInput,
  options: DateStampOptions,
): Promise<DateStampResult> {
  const label = formatDate(options.date, options.style);
  if (label === null) {
    return { ok: false, code: 'INVALID_DATE', message: 'Pick a real calendar date.' };
  }
  const lineError = validateLine(label, 40);
  if (lineError !== null) {
    return { ok: false, code: 'INVALID_DATE', message: lineError };
  }
  const result = await stampPdfLine({
    name: input.name,
    bytes: input.bytes,
    text: label,
    maxTextLength: 40,
    sizePt: options.sizePt,
    marginMm: options.marginMm,
    pages: options.pages,
    placement: options.placement,
  });
  if (!result.ok) return result;
  return { ...result, label };
}
