// SPDX-License-Identifier: AGPL-3.0-or-later
// Base64 and percent-encoding, both directions, kept pure so the edge cases (UTF-8, the
// difference between a path segment and a query value) are unit-tested without a browser.

export type Base64Variant = 'standard' | 'url';

export type EncodeResult = { ok: true; text: string } | { ok: false; message: string };

/** UTF-8 safe: btoa alone throws on anything above U+00FF, which is most input today. */
function toBase64(bytes: Uint8Array, variant: Base64Variant): string {
  let binary = '';
  // Chunked so a very long string does not blow the argument limit of String.fromCharCode.
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  const encoded = btoa(binary);
  return variant === 'url' ? encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : encoded;
}

function fromBase64(text: string): Uint8Array {
  const normalised = text.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  const padded = normalised.length % 4 === 0 ? normalised : normalised.padEnd(normalised.length + (4 - (normalised.length % 4)), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function base64Encode(text: string, variant: Base64Variant = 'standard'): string {
  return toBase64(new TextEncoder().encode(text), variant);
}

export type DecodeResult = { ok: true; text: string; bytes: number } | { ok: false; message: string };

/** Refuses anything that is not base64 rather than returning mojibake. */
export function base64Decode(text: string): DecodeResult {
  const cleaned = text.trim();
  if (cleaned === '') return { ok: false, message: 'Paste some base64 first.' };
  if (!/^[A-Za-z0-9+/=_\-\s]+$/.test(cleaned)) {
    return { ok: false, message: 'That is not base64: it contains characters outside A–Z, a–z, 0–9, +, / and =.' };
  }
  try {
    const bytes = fromBase64(cleaned);
    // A text decoder with fatal:true rejects bytes that are not UTF-8, which is a useful signal:
    // the input is probably a binary file, not text.
    const text_ = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { ok: true, text: text_, bytes: bytes.length };
  } catch {
    return {
      ok: false,
      message: 'That decodes to bytes, but not to text: it is probably an image or another binary file, not readable text.',
    };
  }
}

export type PercentMode = 'component' | 'path' | 'query' | 'all';

/** encodeURIComponent is too aggressive for a whole URL, and encodeURI too lax for a value. */
export function percentEncode(text: string, mode: PercentMode): string {
  if (mode === 'component') return encodeURIComponent(text);
  if (mode === 'path') return encodeURI(text).replace(/[?#]/g, (match) => encodeURIComponent(match));
  if (mode === 'query') return encodeURIComponent(text).replace(/%20/g, '+');
  return text.replace(/[^A-Za-z0-9._~-]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

export function percentDecode(text: string): DecodeResult {
  const cleaned = text.trim();
  if (cleaned === '') return { ok: false, message: 'Paste something to decode first.' };
  if (!/%[0-9A-Fa-f]{2}/.test(cleaned)) {
    return { ok: false, message: 'That contains no percent-encoded characters (%xx), so there is nothing to decode.' };
  }
  try {
    // A '+' is a space only in a query string; decoding it elsewhere would corrupt real pluses.
    return { ok: true, text: decodeURIComponent(cleaned.replace(/\+/g, ' ')), bytes: cleaned.length };
  } catch {
    return { ok: false, message: 'That has a broken percent sequence: every % must be followed by two hex digits.' };
  }
}

/** Escape and unescape the five characters HTML reserves, without a framework in the way. */
export function htmlEncode(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function htmlDecode(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}
