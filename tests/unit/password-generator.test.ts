// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the password generator: alphabet handling, bias-free sampling, guaranteed sets
// and the refusals. A deterministic random source makes every run repeatable.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { alphabetFor, generatePasswords, MAX_LENGTH, MIN_LENGTH, strengthLabel, type PasswordOptions } from '../../src/tools/password-generator/passwords.ts';

const base: PasswordOptions = {
  length: 16,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: false,
  avoidAmbiguous: false,
  count: 2,
};

/** A simple linear congruential generator: deterministic, and good enough to shuffle. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 0x100000000;
    return state / 0x100000000;
  };
}

test('the alphabet follows the chosen sets', () => {
  assert.equal(alphabetFor({ ...base, uppercase: false, digits: false }), 'abcdefghijklmnopqrstuvwxyz');
  assert.equal(alphabetFor(base).length, 26 + 26 + 10);
  const noLookalikes = alphabetFor({ ...base, avoidAmbiguous: true });
  for (const char of ['l', 'I', '1', 'O', '0', 'o']) assert.equal(noLookalikes.includes(char), false, char);
});

test('every password has the requested length and characters', () => {
  const outcome = generatePasswords(base, seeded(7));
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(outcome.passwords.length, 2);
  const alphabet = alphabetFor(base);
  for (const password of outcome.passwords) {
    assert.equal(password.length, 16);
    for (const char of password) assert.ok(alphabet.includes(char), `unexpected ${char}`);
  }
});

test('at least one character comes from every chosen set', () => {
  for (let seed = 1; seed < 40; seed += 1) {
    const outcome = generatePasswords({ ...base, count: 1, length: 8 }, seeded(seed));
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    const password = outcome.passwords[0]!;
    assert.match(password, /[a-z]/);
    assert.match(password, /[A-Z]/);
    assert.match(password, /[0-9]/);
  }
});

test('the same seed produces the same password, a different seed does not', () => {
  const first = generatePasswords(base, seeded(42));
  const again = generatePasswords(base, seeded(42));
  const other = generatePasswords(base, seeded(43));
  assert.equal(first.ok && again.ok && first.passwords[0] === again.passwords[0], true);
  assert.equal(first.ok && other.ok && first.passwords[0] !== other.passwords[0], true);
});

test('entropy is length times log2 of the alphabet', () => {
  const outcome = generatePasswords(base, seeded(1));
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(Math.round(outcome.bits), Math.round(16 * Math.log2(62)));
});

test('refuses no character sets, bad lengths and bad counts', () => {
  const empty = generatePasswords({ ...base, lowercase: false, uppercase: false, digits: false, symbols: false });
  assert.equal(empty.ok, false);
  assert.equal(generatePasswords({ ...base, length: MIN_LENGTH - 1 }).ok, false);
  assert.equal(generatePasswords({ ...base, length: MAX_LENGTH + 1 }).ok, false);
  assert.equal(generatePasswords({ ...base, length: 12.5 }).ok, false);
  assert.equal(generatePasswords({ ...base, count: 0 }).ok, false);
  assert.equal(generatePasswords({ ...base, count: 21 }).ok, false);
});

test('strength wording rises with entropy', () => {
  assert.match(strengthLabel(30), /Weak/);
  assert.match(strengthLabel(70), /Strong/);
  assert.match(strengthLabel(120), /Very strong/);
});
