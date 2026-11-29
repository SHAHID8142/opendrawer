// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the date arithmetic: leap years, month-end clamping, weekdays and the reverse order.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  addDays,
  addMonths,
  breakdown,
  businessDaysBetween,
  dayDifference,
  epochDay,
  formatIso,
  fromEpochDay,
  parseDate,
  shift,
  weeksAndDays,
} from '../../src/tools/date-calculator/dates.ts';

test('parses only yyyy-mm-dd and rejects impossible dates', () => {
  assert.deepEqual(parseDate('2024-02-29'), { year: 2024, month: 2, day: 29 });
  assert.equal(parseDate('2023-02-29'), null);
  assert.equal(parseDate('29/02/2024'), null);
  assert.equal(parseDate('2024-13-01'), null);
});

test('epoch days round-trip', () => {
  const parts = { year: 2025, month: 12, day: 31 };
  assert.deepEqual(fromEpochDay(epochDay(parts)), parts);
});

test('day difference is signed', () => {
  assert.equal(dayDifference(parseDate('2024-01-01')!, parseDate('2024-01-31')!), 30);
  assert.equal(dayDifference(parseDate('2024-01-31')!, parseDate('2024-01-01')!), -30);
  assert.equal(dayDifference(parseDate('2024-01-01')!, parseDate('2024-03-01')!), 60);
});

test('calendar breakdown handles month ends and reverse order', () => {
  // 15 Jan + 1 month = 15 Feb, then 28 days to 14 Mar in a leap year.
  const forward = breakdown(parseDate('2024-01-15')!, parseDate('2024-03-14')!);
  assert.deepEqual(forward.parts, { years: 0, months: 1, days: 28 });
  assert.equal(forward.sign, 1);
  const reverse = breakdown(parseDate('2024-03-14')!, parseDate('2024-01-15')!);
  assert.deepEqual(reverse.parts, { years: 0, months: 1, days: 28 });
  assert.equal(reverse.sign, -1);
});

test('adding months clamps to the last day of a shorter month', () => {
  assert.deepEqual(addMonths(parseDate('2024-01-31')!, 1), { year: 2024, month: 2, day: 29 });
  assert.deepEqual(addMonths(parseDate('2023-01-31')!, 1), { year: 2023, month: 2, day: 28 });
  assert.deepEqual(addMonths(parseDate('2024-12-15')!, 1), { year: 2025, month: 1, day: 15 });
  assert.deepEqual(addMonths(parseDate('2024-03-31')!, -1), { year: 2024, month: 2, day: 29 });
});

test('addDays crosses year boundaries', () => {
  assert.equal(formatIso(addDays(parseDate('2024-12-31')!, 1)), '2025-01-01');
  assert.equal(formatIso(addDays(parseDate('2024-01-01')!, -1)), '2023-12-31');
});

test('weekdays skip Saturdays and Sundays', () => {
  // 2024-01-01 is a Monday; one week later is Monday again, so five weekdays.
  assert.equal(businessDaysBetween(parseDate('2024-01-01')!, parseDate('2024-01-08')!), 5);
  assert.equal(businessDaysBetween(parseDate('2024-01-01')!, parseDate('2024-01-01')!), 0);
  assert.equal(businessDaysBetween(parseDate('2024-01-08')!, parseDate('2024-01-01')!), 5);
});

test('weeks and days split the remainder', () => {
  assert.deepEqual(weeksAndDays(17), { weeks: 2, days: 3 });
  assert.deepEqual(weeksAndDays(0), { weeks: 0, days: 0 });
});

test('shift applies years, months, weeks and days in that order', () => {
  assert.equal(formatIso(shift(parseDate('2024-01-31')!, { years: 1, months: 1, weeks: 0, days: 0 })), '2025-02-28');
  assert.equal(formatIso(shift(parseDate('2024-05-01')!, { years: 0, months: 0, weeks: 2, days: 1 })), '2024-05-16');
});
