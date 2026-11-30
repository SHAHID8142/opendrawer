// SPDX-License-Identifier: AGPL-3.0-or-later
// Hashes for text and files through WebCrypto, which is available in every browser this site
// targets and in Node, so the digests can be checked against published test vectors.

export type HashAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

export const HASHES: { id: HashAlgorithm; label: string; note: string }[] = [
  { id: 'SHA-1', label: 'SHA-1', note: 'Broken for signatures; still fine as a cheap checksum' },
  { id: 'SHA-256', label: 'SHA-256', note: 'The default choice' },
  { id: 'SHA-384', label: 'SHA-384', note: 'Longer SHA-2 variant' },
  { id: 'SHA-512', label: 'SHA-512', note: 'Longest SHA-2 variant' },
];

export type HashOutcome = { ok: true; hex: string; bits: number } | { ok: false; message: string };

export function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function hashBytes(bytes: Uint8Array, algorithm: HashAlgorithm): Promise<HashOutcome> {
  try {
    // A copied buffer avoids handing WebCrypto a view that shares a larger backing array.
    const digest = await crypto.subtle.digest(algorithm, bytes.slice().buffer);
    const result = new Uint8Array(digest);
    return { ok: true, hex: toHex(result), bits: result.length * 8 };
  } catch {
    return { ok: false, message: `${algorithm} is not available in this browser.` };
  }
}

export async function hashText(text: string, algorithm: HashAlgorithm): Promise<HashOutcome> {
  return hashBytes(new TextEncoder().encode(text), algorithm);
}

/**
 * A short fingerprint for comparing two hashes by eye. Comparing prefixes is not a security
 * check; it is for spotting a changed file in a list.
 */
export function fingerprint(hex: string): string {
  return hex.slice(0, 8).match(/.{1,4}/g)?.join(' ') ?? hex.slice(0, 8);
}
