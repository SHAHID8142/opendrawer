// SPDX-License-Identifier: AGPL-3.0-or-later
// Same-origin base URLs for the PDF.js runtime assets: the standard-font substitutes
// (16 files, 816 KB, copied from pdfjs-dist on every build by copy-ocr-assets.mjs) so
// Helvetica/Times/Foxit faces render identically on every device instead of falling
// back to whatever system fonts happen to be installed.

export const STANDARD_FONT_DATA_URL = '/standard-fonts/';

/** Standard getDocument params every call site should spread. */
export function pdfDocumentParams(bytes: Uint8Array): {
  data: Uint8Array;
  useSystemFonts: false;
  standardFontDataUrl: string;
} {
  return { data: bytes, useSystemFonts: false, standardFontDataUrl: STANDARD_FONT_DATA_URL };
}
