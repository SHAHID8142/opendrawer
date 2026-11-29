// SPDX-License-Identifier: AGPL-3.0-or-later
// time-zone: converts a wall-clock time in one IANA zone to another. The offset comes from
// the browser's own time-zone database, so daylight-saving rules stay correct. Pure.

export interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export type ZoneOutcome = { ok: true; iso: string; text: string; utc: string } | { ok: false; message: string };

/** A short list of common zones; any IANA name the browser knows also works. */
export const ZONES = [
  'UTC',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Istanbul',
  'Europe/Moscow',
  'Africa/Cairo',
  'Africa/Lagos',
  'Africa/Nairobi',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Shanghai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
  'America/Sao_Paulo',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
];

export function isValidZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Milliseconds that must be added to the instant to get this zone's wall clock. */
export function zoneOffsetMs(instant: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const read = (type: string): number => Number(parts.find((part) => part.type === type)?.value ?? '0');
  const asUtc = Date.UTC(read('year'), read('month') - 1, read('day'), read('hour'), read('minute'), read('second'));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** The UTC instant for a wall-clock time in `zone`. Ambiguous DST hours resolve to the earlier one. */
export function wallTimeToInstant(wall: WallTime, zone: string): number {
  const naive = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
  let instant = naive - zoneOffsetMs(naive, zone);
  // One correction pass settles the edge where the naive guess lands on the other side of a DST change.
  instant = naive - zoneOffsetMs(instant, zone);
  return instant;
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatInZone(instant: number, zone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hourCycle: 'h23',
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(instant));
  const read = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return `${read('weekday')} ${read('day')} ${read('month')} ${read('year')}, ${read('hour')}:${read('minute')}`;
}

/** Full conversion with the offset and the UTC instant spelled out. */
export function convertZone(wall: WallTime, fromZone: string, toZone: string): ZoneOutcome {
  if (!isValidZone(fromZone)) return { ok: false, message: `"${fromZone}" is not a time zone this browser knows.` };
  if (!isValidZone(toZone)) return { ok: false, message: `"${toZone}" is not a time zone this browser knows.` };
  if (wall.hour > 23 || wall.minute > 59) return { ok: false, message: 'Enter an hour from 0 to 23 and minutes from 0 to 59.' };

  const instant = wallTimeToInstant(wall, fromZone);
  const utc = new Date(instant);
  const offsetMinutes = Math.round(zoneOffsetMs(instant, toZone) / 60000);
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absolute = Math.abs(offsetMinutes);
  return {
    ok: true,
    iso: utc.toISOString(),
    text: formatInZone(instant, toZone),
    utc: `${utc.getUTCFullYear()}-${twoDigits(utc.getUTCMonth() + 1)}-${twoDigits(utc.getUTCDate())} ${twoDigits(utc.getUTCHours())}:${twoDigits(utc.getUTCMinutes())} UTC (${toZone} is UTC${sign}${twoDigits(Math.floor(absolute / 60))}:${twoDigits(absolute % 60)})`,
  };
}
