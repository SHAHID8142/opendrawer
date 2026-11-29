// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the loan maths: the known amortisation figure, the zero-rate case and the refusals.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { money, monthlyPayment, summariseLoan } from '../../src/tools/loan-calculator/loan.ts';

test('matches the standard amortisation formula', () => {
  // 200,000 at 6.5% over 20 years: the standard formula gives 1,491.15 a month.
  const payment = monthlyPayment(200000, 6.5, 240);
  assert.ok(Math.abs(payment - 1491.15) < 0.02, `got ${payment}`);
});

test('a zero rate divides the principal evenly', () => {
  assert.equal(monthlyPayment(12000, 0, 12), 1000);
  const result = summariseLoan({ principal: 12000, annualRate: 0, months: 12 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.summary.totalInterest, 0);
  assert.equal(result.summary.totalPaid, 12000);
});

test('totals agree with the schedule and the balance reaches zero', () => {
  const result = summariseLoan({ principal: 5000, annualRate: 12, months: 24 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const { summary } = result;
  assert.equal(Math.round(summary.monthlyPayment * 24), Math.round(summary.totalPaid));
  assert.ok(summary.totalInterest > 0);
  assert.equal(summary.years.at(-1)?.balance, 0);
  assert.equal(summary.years.length, 2);
});

test('refuses nonsense instead of returning a number', () => {
  for (const bad of [
    { principal: 0, annualRate: 5, months: 12 },
    { principal: 1000, annualRate: -1, months: 12 },
    { principal: 1000, annualRate: 500, months: 12 },
    { principal: 1000, annualRate: 5, months: 0 },
    { principal: 1000, annualRate: 5, months: 12.5 },
    { principal: 1000, annualRate: 5, months: 601 },
  ]) {
    assert.equal(summariseLoan(bad).ok, false, JSON.stringify(bad));
  }
});

test('money keeps two decimals and the caller symbol', () => {
  assert.equal(money(1491.0876, '$'), '$1,491.09');
  assert.equal(money(0, '€'), '€0.00');
});
