// SPDX-License-Identifier: AGPL-3.0-or-later
// date-calculator: calendar arithmetic on plain dates. Everything works in UTC midnight so
// daylight saving can never add or drop a day. Pure, so the month-end and leap-year rules
// are unit-tested.

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export interface Breakdown {
  years: number;
  months: number;
  days: number;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isValidDate(parts: DateParts): boolean {
  if (!Number.isInteger(parts.year) || parts.year < 1 || parts.year > 9999) return false;
  if (!Number.isInteger(parts.month) || parts.month < 1 || parts.month > 12) return false;
  return Number.isInteger(parts.day) && parts.day >= 1 && parts.day <= daysInMonth(parts.year, parts.month);
}

/** Accepts yyyy-mm-dd only; other orders are ambiguous and are refused rather than guessed. */
export function parseDate(text: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  return isValidDate(parts) ? parts : null;
}

export function formatIso(parts: DateParts): string {
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

/** Days since 1970-01-01, counted at UTC midnight. */
export function epochDay(parts: DateParts): number {
  return Math.round(Date.UTC(parts.year, parts.month - 1, parts.day) / 86400000);
}

export function fromEpochDay(day: number): DateParts {
  const date = new Date(day * 86400000);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** Signed difference in whole days: positive when `to` is later than `from`. */
export function dayDifference(from: DateParts, to: DateParts): number {
  return epochDay(to) - epochDay(from);
}

/** Weekdays (Monday–Friday) between two dates. Holidays are not known here. */
export function businessDaysBetween(from: DateParts, to: DateParts): number {
  const total = dayDifference(from, to);
  if (total === 0) return 0;
  const start = total > 0 ? epochDay(from) : epochDay(to);
  const length = Math.abs(total);
  let count = 0;
  for (let index = 0; index < length; index += 1) {
    const weekday = new Date((start + index) * 86400000).getUTCDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
  }
  return count;
}

export function addDays(parts: DateParts, days: number): DateParts {
  return fromEpochDay(epochDay(parts) + days);
}

/** Adds calendar months, clamping to the last day when the target month is shorter. */
export function addMonths(parts: DateParts, months: number): DateParts {
  const zeroBased = parts.year * 12 + (parts.month - 1) + months;
  const year = Math.floor(zeroBased / 12);
  const month = (zeroBased % 12) + 1;
  const day = Math.min(parts.day, daysInMonth(year, month));
  return { year, month, day };
}

export function addYears(parts: DateParts, years: number): DateParts {
  return addMonths(parts, years * 12);
}

/** Calendar breakdown from `from` to `to`, always non-negative parts plus a direction. */
export function breakdown(from: DateParts, to: DateParts): { parts: Breakdown; sign: 1 | -1; totalDays: number } {
  const totalDays = dayDifference(from, to);
  const sign: 1 | -1 = totalDays < 0 ? -1 : 1;
  const start = sign === 1 ? from : to;
  const end = sign === 1 ? to : from;

  let years = end.year - start.year;
  let months = end.month - start.month;
  let days = end.day - start.day;
  if (days < 0) {
    months -= 1;
    const previous = addMonths({ ...end, day: 1 }, -1);
    days += daysInMonth(previous.year, previous.month);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { parts: { years, months, days }, sign, totalDays: Math.abs(totalDays) };
}

/** Days between two dates as weeks plus the remaining days. */
export function weeksAndDays(days: number): { weeks: number; days: number } {
  const magnitude = Math.abs(days);
  return { weeks: Math.floor(magnitude / 7), days: magnitude % 7 };
}

/** Adds a signed number of days, weeks, months and years in one step, months first. */
export function shift(
  parts: DateParts,
  amount: { days: number; weeks: number; months: number; years: number },
): DateParts {
  const withYears = addYears(parts, amount.years);
  const withMonths = addMonths(withYears, amount.months);
  return addDays(withMonths, amount.days + amount.weeks * 7);
}
