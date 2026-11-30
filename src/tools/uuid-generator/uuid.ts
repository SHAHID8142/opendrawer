// SPDX-License-Identifier: AGPL-3.0-or-later
// UUID v4 from the platform's own randomness, plus the formatting choices people actually need.

export type UuidFormat = 'lower' | 'upper' | 'compact';

export interface UuidOptions {
  count: number;
  format: UuidFormat;
}

export const MAX_UUIDS = 500;

function randomByte(): number {
  const bytes = new Uint8Array(1);
  crypto.getRandomValues(bytes);
  return bytes[0] ?? 0;
}

/**
 * RFC 4122 version 4: 122 random bits with the version and variant nibbles set. crypto.randomUUID
 * exists in modern browsers and in Node, but building it by hand keeps this testable everywhere
 * and makes the version bits explicit.
 */
export function uuidV4(): string {
  const bytes = new Uint8Array(16);
  for (let index = 0; index < 16; index += 1) bytes[index] = randomByte();
  // Version 4 in the high nibble of byte 6, variant 10 in the top bits of byte 8.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function formatUuid(value: string, format: UuidFormat): string {
  if (format === 'lower') return value;
  if (format === 'upper') return value.toUpperCase();
  return value.replace(/-/g, '');
}

export function makeUuids(options: UuidOptions): string[] {
  const count = Math.min(MAX_UUIDS, Math.max(1, Math.round(options.count)));
  return Array.from({ length: count }, () => formatUuid(uuidV4(), options.format));
}

/** True for a string that carries the v4 version and RFC variant bits where they belong. */
export function isUuidV4(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
