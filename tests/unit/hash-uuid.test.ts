// SPDX-License-Identifier: AGPL-3.0-or-later
// Digests are checked against the NIST and RFC vectors rather than against themselves, and the
// UUID generator is checked for the version bits and for real randomness.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { fingerprint, hashBytes, hashText, toHex } from '../../src/tools/hash-generator/hash.ts';
import { formatUuid, isUuidV4, makeUuids, uuidV4 } from '../../src/tools/uuid-generator/uuid.ts';

test('SHA-256 matches the published vector for "abc"', async () => {
  const result = await hashText('abc', 'SHA-256');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.hex, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(result.bits, 256);
});

test('an empty input hashes to the published empty-string digest', async () => {
  const result = await hashText('', 'SHA-256');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.hex, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('SHA-1, SHA-384 and SHA-512 match their vectors', async () => {
  const one = await hashText('abc', 'SHA-1');
  assert.equal(one.ok && one.hex, 'a9993e364706816aba3e25717850c26c9cd0d89d');

  const three = await hashText('abc', 'SHA-384');
  assert.equal(
    three.ok && three.hex,
    'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
  );

  const five = await hashText('abc', 'SHA-512');
  assert.equal(
    five.ok && five.hex,
    'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
  );
});

test('bytes hash the same as the text they encode', async () => {
  const bytes = new TextEncoder().encode('Grüße');
  const fromBytes = await hashBytes(bytes, 'SHA-256');
  const fromText = await hashText('Grüße', 'SHA-256');
  assert.equal(fromBytes.ok && fromBytes.hex, fromText.ok && fromText.hex);
});

test('hex conversion keeps leading zeros', () => {
  assert.equal(toHex(new Uint8Array([0, 1, 15, 255])), '00010fff');
  assert.equal(fingerprint('ba7816bf8f01cfea'), 'ba78 16bf');
});

test('every UUID carries the v4 version and RFC variant bits', () => {
  for (let index = 0; index < 200; index += 1) {
    const value = uuidV4();
    assert.equal(isUuidV4(value), true, value);
    assert.equal(value.length, 36);
  }
});

test('two runs never collide, which is the whole point', () => {
  const seen = new Set(makeUuids({ count: 500, format: 'lower' }));
  assert.equal(seen.size, 500);
});

test('formatting follows the chosen case and separators', () => {
  const value = '123e4567-e89b-42d3-a456-426614174000';
  assert.equal(formatUuid(value, 'upper'), value.toUpperCase());
  assert.equal(formatUuid(value, 'compact'), '123e4567e89b42d3a456426614174000');
  assert.equal(formatUuid(value, 'lower'), value);
});

test('the count is clamped instead of trusted', () => {
  assert.equal(makeUuids({ count: 0, format: 'lower' }).length, 1);
  assert.equal(makeUuids({ count: 5000, format: 'lower' }).length, 500);
  assert.equal(makeUuids({ count: 12.4, format: 'lower' }).length, 12);
});
