// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the time-zone conversion: known offsets, a daylight-saving date and a bad zone.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { convertZone, formatInZone, isValidZone, wallTimeToInstant, zoneOffsetMs } from '../../src/tools/time-zone/zones.ts';

test('known offsets are applied', () => {
  const instant = wallTimeToInstant({ year: 2024, month: 1, day: 15, hour: 12, minute: 0 }, 'Asia/Dhaka');
  assert.equal(new Date(instant).toISOString(), '2024-01-15T06:00:00.000Z');
  const kolkata = wallTimeToInstant({ year: 2024, month: 1, day: 15, hour: 12, minute: 0 }, 'Asia/Kolkata');
  assert.equal(new Date(kolkata).toISOString(), '2024-01-15T06:30:00.000Z');
});

test('daylight saving is applied for the date, not today', () => {
  const winter = wallTimeToInstant({ year: 2024, month: 1, day: 15, hour: 12, minute: 0 }, 'America/New_York');
  const summer = wallTimeToInstant({ year: 2024, month: 7, day: 15, hour: 12, minute: 0 }, 'America/New_York');
  assert.equal(new Date(winter).toISOString(), '2024-01-15T17:00:00.000Z');
  assert.equal(new Date(summer).toISOString(), '2024-07-15T16:00:00.000Z');
});

test('offset is zero at UTC', () => {
  assert.equal(zoneOffsetMs(Date.UTC(2024, 0, 1), 'UTC'), 0);
});

test('conversion names the target zone and its offset', () => {
  const result = convertZone({ year: 2024, month: 1, day: 15, hour: 9, minute: 0 }, 'Asia/Dhaka', 'Europe/London');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.text, 'Mon 15 Jan 2024, 03:00');
  assert.match(result.utc, /UTC\+00:00/);
});

test('formatting a summer instant shows the local clock', () => {
  const instant = Date.UTC(2024, 6, 1, 12, 0);
  assert.equal(formatInZone(instant, 'Europe/Paris'), 'Mon 01 Jul 2024, 14:00');
});

test('unknown zones are refused with a readable message', () => {
  assert.equal(isValidZone('Mars/Olympus'), false);
  const result = convertZone({ year: 2024, month: 1, day: 1, hour: 0, minute: 0 }, 'Mars/Olympus', 'UTC');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /not a time zone/);
});
