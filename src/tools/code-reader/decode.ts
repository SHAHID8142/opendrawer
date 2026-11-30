// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads a code back out of a picture: QR through jsQR, the 1D formats through ZXing. Both
// decoders are lazy-loaded, so a visitor who never scans anything downloads neither.
// Pure pixel work, so the node tests can feed it codes our own encoders produced.

export interface CodeRead {
  text: string;
  /** Consumer-facing name, e.g. "QR code" or "EAN-13". */
  format: string;
}

/** ZXing counts, so a failed decode is a normal return here rather than the exception it throws. */
const BARCODE_FORMATS: Record<string, string> = {
  CODE_128: 'Code 128',
  CODE_39: 'Code 39',
  EAN_13: 'EAN-13',
  EAN_8: 'EAN-8',
  UPC_A: 'UPC-A',
  UPC_E: 'UPC-E',
  ITF: 'ITF',
  CODABAR: 'Codabar',
};

/** jsQR wants RGBA; ZXing is happy with one luminance byte per pixel. */
function luminanceOf(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height);
  for (let index = 0; index < width * height; index += 1) {
    const at = index * 4;
    // Integer weights for the usual perceptual mix of red, green and blue.
    out[index] = ((rgba[at] ?? 0) * 77 + (rgba[at + 1] ?? 0) * 150 + (rgba[at + 2] ?? 0) * 29) >> 8;
  }
  return out;
}

/** Flips light and dark, which is what a white code on a dark background needs. */
function invert(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  for (let index = 0; index < rgba.length; index += 4) {
    out[index] = 255 - (rgba[index] ?? 0);
    out[index + 1] = 255 - (rgba[index + 1] ?? 0);
    out[index + 2] = 255 - (rgba[index + 2] ?? 0);
    out[index + 3] = 255;
  }
  return out;
}

export async function decodeQr(rgba: Uint8ClampedArray, width: number, height: number): Promise<CodeRead | null> {
  const { default: jsQR } = await import('jsqr');
  const found = jsQR(rgba, width, height, { inversionAttempts: 'attemptBoth' });
  if (!found || found.data === '') return null;
  return { text: found.data, format: 'QR code' };
}

export async function decodeBars(rgba: Uint8ClampedArray, width: number, height: number): Promise<CodeRead | null> {
  const zxing = await import('@zxing/library');
  const luminance = luminanceOf(rgba, width, height);
  const reader = new zxing.MultiFormatReader();
  const hints = new Map();
  hints.set(zxing.DecodeHintType.POSSIBLE_FORMATS, [
    zxing.BarcodeFormat.CODE_128,
    zxing.BarcodeFormat.CODE_39,
    zxing.BarcodeFormat.EAN_13,
    zxing.BarcodeFormat.EAN_8,
    zxing.BarcodeFormat.UPC_A,
    zxing.BarcodeFormat.UPC_E,
    zxing.BarcodeFormat.ITF,
    zxing.BarcodeFormat.CODABAR,
  ]);
  hints.set(zxing.DecodeHintType.TRY_HARDER, true);
  try {
    const source = new zxing.RGBLuminanceSource(luminance, width, height);
    const bitmap = new zxing.BinaryBitmap(new zxing.HybridBinarizer(source));
    const result = reader.decode(bitmap, hints as never);
    // BarcodeFormat is a numeric enum, so the name comes from the reverse mapping.
    const name = zxing.BarcodeFormat[result.getBarcodeFormat()] ?? '';
    const format = BARCODE_FORMATS[name] ?? 'Barcode';
    return { text: result.getText(), format };
  } catch {
    // ZXing signals "nothing here" with NotFoundException; it is not an error for the user.
    return null;
  } finally {
    reader.reset();
  }
}

/** QR first (it is the cheapest and the most common), then the linear formats, then inverted. */
export async function readCode(rgba: Uint8ClampedArray, width: number, height: number): Promise<CodeRead | null> {
  const direct = (await decodeQr(rgba, width, height)) ?? (await decodeBars(rgba, width, height));
  if (direct) return direct;
  return (await decodeQr(invert(rgba), width, height)) ?? (await decodeBars(invert(rgba), width, height));
}

/**
 * Guesses what a payload is, so the result can explain itself. This is a label only: nothing
 * is fetched, opened or followed.
 */
export function describePayload(text: string): string {
  const head = text.slice(0, 24).trim();
  if (/^WIFI:/i.test(head)) return 'Wi-Fi network';
  if (/^BEGIN:VCARD/i.test(head)) return 'Contact card';
  if (/^BEGIN:VEVENT/i.test(head)) return 'Calendar event';
  if (/^MATMSG:/i.test(head)) return 'Email message';
  if (/^SMSTO:/i.test(head)) return 'Text message';
  if (/^mailto:/i.test(head)) return 'Email address';
  if (/^(tel|facetime):/i.test(head)) return 'Phone number';
  if (/^geo:/i.test(head)) return 'Location';
  if (/^https?:\/\//i.test(head)) return 'Web address';
  return 'Plain text';
}
