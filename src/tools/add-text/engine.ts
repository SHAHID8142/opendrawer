// SPDX-License-Identifier: AGPL-3.0-or-later
// add-text: validates the line and delegates the stamp pipeline to lib/text-stamp.

import {
  stampPdfLine,
  validateLine,
  type StampLineErrorCode,
  type StampLineResult,
  type TextPlacement,
} from '../../lib/text-stamp.ts';

export interface AddTextFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface AddTextOptions {
  text: string;
  placement: TextPlacement;
  /** Font size in points. */
  sizePt: number;
  marginMm: number;
  pages: number[];
}

export type AddTextErrorCode = StampLineErrorCode;
export type AddTextResult = StampLineResult;

export const MAX_TEXT_LENGTH = 200;

export async function addTextToPdf(
  input: AddTextFileInput,
  options: AddTextOptions,
): Promise<AddTextResult> {
  const lineError = validateLine(options.text, MAX_TEXT_LENGTH);
  if (lineError !== null) {
    return { ok: false, code: 'INVALID_TEXT', message: lineError };
  }
  return stampPdfLine({
    name: input.name,
    bytes: input.bytes,
    text: options.text,
    maxTextLength: MAX_TEXT_LENGTH,
    sizePt: options.sizePt,
    marginMm: options.marginMm,
    pages: options.pages,
    placement: options.placement,
  });
}
