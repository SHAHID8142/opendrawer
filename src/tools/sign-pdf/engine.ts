// SPDX-License-Identifier: AGPL-3.0-or-later
// sign-pdf: places a signature image or types a name on chosen pages. Neither is a
// certified electronic signature — the UI must say so on every result.

import type { PDFDocument } from 'pdf-lib';
import { looksLikePdf } from '../../lib/pdf.ts';
import { placeImage, type Placement } from '../../lib/image-place.ts';
import { MM_TO_PT } from '../add-image/engine.ts';
import {
  MAX_STAMP_MARGIN_MM,
  MAX_STAMP_SIZE_PT,
  MIN_STAMP_SIZE_PT,
  STAMP_MM_TO_PT,
  nonLatinSample,
  placeText,
} from '../../lib/text-stamp.ts';

export interface SignPdfInput {
  name: string;
  bytes: Uint8Array;
}

export interface SignatureImage {
  name: string;
  bytes: Uint8Array;
}

export interface SignImageOptions {
  image: SignatureImage;
  placement: Placement;
  widthMm: number;
  marginMm: number;
  pages: number[];
}

export interface SignNameOptions {
  typedName: string;
  placement: Placement;
  sizePt: number;
  marginMm: number;
  pages: number[];
}

export type SignErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'UNSUPPORTED_IMAGE'
  | 'INVALID_TEXT'
  | 'INVALID_OPTIONS'
  | 'EMPTY'
  | 'PAGE_OUT_OF_RANGE'
  | 'FAILED';

export type SignResult =
  | { ok: true; bytes: Uint8Array; placed: number }
  | { ok: false; code: SignErrorCode; message: string };

export const MAX_NAME_LENGTH = 60;
export const MIN_IMAGE_WIDTH_MM = 15;
export const MAX_IMAGE_WIDTH_MM = 120;

function marginError(marginMm: number): SignResult | null {
  if (!Number.isFinite(marginMm) || marginMm < 0 || marginMm > MAX_STAMP_MARGIN_MM) {
    return failure('INVALID_OPTIONS', `Choose a margin up to ${MAX_STAMP_MARGIN_MM} mm.`);
  }
  return null;
}

function failure(code: SignErrorCode, message: string): SignResult {
  return { ok: false, code, message };
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

async function loadPdfForSigning(
  input: SignPdfInput,
  verb: string,
): Promise<{ ok: true; pdf: PDFDocument } | { ok: false; result: SignResult }> {
  if (!looksLikePdf(input.bytes)) {
    return { ok: false, result: failure('NOT_PDF', `"${input.name}" is not a PDF file.`) };
  }
  const { PDFDocument } = await import('pdf-lib');
  try {
    const pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
    return { ok: true, pdf };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return {
        ok: false,
        result: failure('ENCRYPTED', `"${input.name}" is password protected. Remove the password first, then ${verb}.`),
      };
    }
    return {
      ok: false,
      result: failure('CORRUPT', `"${input.name}" could not be read. The file may be damaged or incomplete.`),
    };
  }
}

function pageBoundsError(pdf: PDFDocument, pages: number[]): SignResult | null {
  const pageCount = pdf.getPageCount();
  const unique = [...new Set(pages)];
  for (const pageNumber of unique) {
    if (pageNumber < 1 || pageNumber > pageCount) {
      return failure(
        'PAGE_OUT_OF_RANGE',
        `Page ${pageNumber} does not exist: this document has ${pageCount} page${pageCount === 1 ? '' : 's'}.`,
      );
    }
  }
  return null;
}

/** Places a PNG or JPEG signature image, preserving transparency for PNG. */
export async function placeSignatureImage(
  input: SignPdfInput,
  options: SignImageOptions,
): Promise<SignResult> {
  if (!isPng(options.image.bytes) && !isJpeg(options.image.bytes)) {
    return failure(
      'UNSUPPORTED_IMAGE',
      `"${options.image.name}" is not a PNG or JPEG. Sign on white paper, photograph it, and export it as PNG or JPEG.`,
    );
  }
  if (options.pages.length === 0) {
    return failure('EMPTY', 'Select at least one page to sign.');
  }
  if (
    !Number.isFinite(options.widthMm) ||
    options.widthMm < MIN_IMAGE_WIDTH_MM ||
    options.widthMm > MAX_IMAGE_WIDTH_MM
  ) {
    return failure(
      'INVALID_OPTIONS',
      `Choose a signature width between ${MIN_IMAGE_WIDTH_MM} and ${MAX_IMAGE_WIDTH_MM} mm.`,
    );
  }
  const imageMargin = marginError(options.marginMm);
  if (imageMargin) return imageMargin;
  const loaded = await loadPdfForSigning(input, 'sign it');
  if (!loaded.ok) return loaded.result;
  const pdf = loaded.pdf;
  const bounds = pageBoundsError(pdf, options.pages);
  if (bounds) return bounds;

  try {
    const image = isPng(options.image.bytes)
      ? await pdf.embedPng(options.image.bytes)
      : await pdf.embedJpg(options.image.bytes);
    for (const pageNumber of [...new Set(options.pages)]) {
      const page = pdf.getPage(pageNumber - 1);
      const box = page.getCropBox();
      const placed = placeImage(box, image.width / image.height, options.widthMm * MM_TO_PT, options.marginMm * MM_TO_PT, options.placement);
      page.drawImage(image, { x: placed.x, y: placed.y, width: placed.width, height: placed.height });
    }
    return { ok: true, bytes: await pdf.save(), placed: options.pages.length };
  } catch {
    return failure('FAILED', 'The signature could not be written. Try a smaller image.');
  }
}

/** Types a name in the chosen corner. A typed name is a label, not a signature act. */
export async function typeSignatureName(
  input: SignPdfInput,
  options: SignNameOptions,
): Promise<SignResult> {
  const name = options.typedName.trim();
  if (name.length === 0) {
    return failure('INVALID_TEXT', 'Type the name to place first.');
  }
  if (name.length > MAX_NAME_LENGTH) {
    return failure('INVALID_TEXT', `Keep the name under ${MAX_NAME_LENGTH} characters.`);
  }
  const offenders = nonLatinSample(name);
  if (offenders.length > 0) {
    return failure('INVALID_TEXT', `The built-in font covers Latin letters only; remove: ${offenders.join(' ')}`);
  }
  if (options.pages.length === 0) {
    return failure('EMPTY', 'Select at least one page to sign.');
  }
  if (
    !Number.isFinite(options.sizePt) ||
    options.sizePt < MIN_STAMP_SIZE_PT ||
    options.sizePt > MAX_STAMP_SIZE_PT
  ) {
    return failure(
      'INVALID_OPTIONS',
      `Choose a name size between ${MIN_STAMP_SIZE_PT} and ${MAX_STAMP_SIZE_PT} points.`,
    );
  }
  const nameMargin = marginError(options.marginMm);
  if (nameMargin) return nameMargin;
  const loaded = await loadPdfForSigning(input, 'sign it');
  if (!loaded.ok) return loaded.result;
  const pdf = loaded.pdf;
  const bounds = pageBoundsError(pdf, options.pages);
  if (bounds) return bounds;

  const { StandardFonts, grayscale } = await import('pdf-lib');
  try {
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    for (const pageNumber of [...new Set(options.pages)]) {
      const page = pdf.getPage(pageNumber - 1);
      const box = page.getCropBox();
      const width = font.widthOfTextAtSize(name, options.sizePt);
      const spot = placeText(box, width, options.sizePt, options.marginMm * STAMP_MM_TO_PT, options.placement);
      page.drawText(name, {
        x: spot.x,
        y: spot.y,
        size: options.sizePt,
        font,
        color: grayscale(0),
      });
    }
    return { ok: true, bytes: await pdf.save(), placed: options.pages.length };
  } catch {
    return failure('FAILED', 'The name could not be written. Try a smaller size.');
  }
}
