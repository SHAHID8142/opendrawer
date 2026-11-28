// SPDX-License-Identifier: AGPL-3.0-or-later
// stamp-pdf: quick preset words (DRAFT, PAID, …) or a custom word, stamped via lib/text-stamp.

import {
  stampPdfLine,
  validateLine,
  type StampLineErrorCode,
  type StampLineResult,
  type TextPlacement,
} from '../../lib/text-stamp.ts';

export interface StampFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface StampOptions {
  /** A preset word or any custom word, e.g. DRAFT, PAID, RECEIVED. */
  word: string;
  placement: TextPlacement;
  sizePt: number;
  marginMm: number;
  pages: number[];
}

export type StampErrorCode = StampLineErrorCode;
export type StampResult = StampLineResult;

export const MAX_WORD_LENGTH = 24;

export const STAMP_PRESETS = [
  'DRAFT',
  'PAID',
  'RECEIVED',
  'COPY',
  'APPROVED',
  'URGENT',
  'CONFIDENTIAL',
  'FINAL',
] as const;

export async function addStampToPdf(
  input: StampFileInput,
  options: StampOptions,
): Promise<StampResult> {
  const lineError = validateLine(options.word, MAX_WORD_LENGTH);
  if (lineError !== null) {
    return { ok: false, code: 'INVALID_TEXT', message: lineError };
  }
  return stampPdfLine({
    name: input.name,
    bytes: input.bytes,
    text: options.word,
    maxTextLength: MAX_WORD_LENGTH,
    sizePt: options.sizePt,
    marginMm: options.marginMm,
    pages: options.pages,
    placement: options.placement,
  });
}
