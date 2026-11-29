// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the tip split: shares add up, rounding is reported and bad input is refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { splitTip } from '../../src/tools/tip-calculator/tip.ts';

test('splits a bill evenly with a tip', () => {
  const result = splitTip({ bill: 60, tipPercent: 15, people: 2 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.result.tip, 9);
  assert.equal(result.result.total, 69);
  assert.equal(result.result.perPerson, 34.5);
});

test('rounds each share up and reports the extra', () => {
  const result = splitTip({ bill: 50, tipPercent: 18, people: 3, roundUp: true });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.result.total, 59);
  assert.equal(result.result.perPerson, 20);
  assert.equal(result.result.roundedTotal, 60);
  assert.equal(result.result.roundingExtra, 1);
});

test('a zero tip and one person are allowed', () => {
  const result = splitTip({ bill: 20, tipPercent: 0, people: 1 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.result.tip, 0);
  assert.equal(result.result.perPerson, 20);
});

test('refuses bad bills, rates and party sizes', () => {
  assert.equal(splitTip({ bill: 0, tipPercent: 15, people: 2 }).ok, false);
  assert.equal(splitTip({ bill: 20, tipPercent: -1, people: 2 }).ok, false);
  assert.equal(splitTip({ bill: 20, tipPercent: 150, people: 2 }).ok, false);
  assert.equal(splitTip({ bill: 20, tipPercent: 15, people: 0 }).ok, false);
  assert.equal(splitTip({ bill: 20, tipPercent: 15, people: 2.5 }).ok, false);
});
