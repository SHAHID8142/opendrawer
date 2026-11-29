// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the QR payload builders: the exact strings scanners expect, with the escaping the
// formats require. Wrong escaping here means a Wi-Fi code that never joins a network.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  contactPayload,
  emailPayload,
  escapeVCard,
  escapeWifi,
  eventPayload,
  geoPayload,
  smsPayload,
  urlPayload,
  wifiPayload,
} from '../../src/tools/qr-code/payloads.ts';

test('Wi-Fi payload escapes the separators and closes with a double semicolon', () => {
  assert.equal(
    wifiPayload({ ssid: 'Cafe;Free', password: 'p:a"s,s\\1', security: 'WPA', hidden: false }),
    'WIFI:T:WPA;S:Cafe\\;Free;P:p\\:a\\"s\\,s\\\\1;;',
  );
});

test('an open Wi-Fi network carries no password field', () => {
  assert.equal(wifiPayload({ ssid: 'Guest', password: 'ignored', security: 'nopass', hidden: true }), 'WIFI:T:nopass;S:Guest;H:true;;');
});

test('email payload encodes the subject and body', () => {
  assert.equal(emailPayload({ to: 'a@b.c', subject: 'Hi there', body: 'Line 1 & 2' }), 'mailto:a@b.c?subject=Hi%20there&body=Line%201%20%26%202');
  assert.equal(emailPayload({ to: 'a@b.c', subject: '', body: '' }), 'mailto:a@b.c');
});

test('SMS and geo payloads keep the expected shape', () => {
  assert.equal(smsPayload({ number: '+1 (555) 010-9999', message: 'Hello' }), 'SMSTO:+15550109999:Hello');
  assert.equal(smsPayload({ number: '+15550109999', message: '' }), 'SMSTO:+15550109999');
  assert.equal(geoPayload({ latitude: '51.5', longitude: '-0.12', label: '' }), 'geo:51.5,-0.12');
  assert.match(geoPayload({ latitude: '51.5', longitude: '-0.12', label: 'London Eye' }), /^geo:51\.5,-0\.12\?q=51\.5,-0\.12\(London%20Eye\)$/);
});

test('vCard escapes text and keeps only the fields that were filled', () => {
  const card = contactPayload({
    firstName: 'Ada',
    lastName: 'Lovelace',
    organisation: 'Analytical; Engines',
    title: '',
    phone: '+44 20 7946 0000',
    email: 'ada@example.com',
    website: 'https://example.com',
    street: '12 St James',
    city: 'London',
    postcode: 'SW1A 1AA',
    country: 'UK',
    note: 'Met; in 1833',
  });
  const lines = card.split('\n');
  assert.equal(lines[0], 'BEGIN:VCARD');
  assert.equal(lines[1], 'VERSION:3.0');
  assert.ok(lines.includes('FN:Ada Lovelace'));
  assert.ok(lines.includes('ORG:Analytical\\; Engines'));
  assert.ok(lines.includes('NOTE:Met\\; in 1833'));
  assert.ok(lines.includes('ADR;TYPE=WORK:;;12 St James;London;;SW1A 1AA;UK'));
  assert.equal(lines.at(-1), 'END:VCARD');
  assert.ok(!card.includes('TITLE:'), 'an empty title must not be written');
});

test('empty contact fields do not produce empty lines', () => {
  const card = contactPayload({
    firstName: 'Solo',
    lastName: '',
    organisation: '',
    title: '',
    phone: '',
    email: '',
    website: '',
    street: '',
    city: '',
    postcode: '',
    country: '',
    note: '',
  });
  assert.equal(card, 'BEGIN:VCARD\nVERSION:3.0\nN:;Solo;;;\nFN:Solo\nEND:VCARD');
});

test('event payload writes floating local times', () => {
  const event = eventPayload({
    title: 'Launch',
    location: 'Studio',
    description: 'Ship it',
    startDate: '2026-03-01',
    startTime: '10:30',
    endDate: '2026-03-01',
    endTime: '11:00',
  });
  assert.ok(event.includes('DTSTART:20260301T103000'));
  assert.ok(event.includes('DTEND:20260301T110000'));
  assert.ok(event.includes('SUMMARY:Launch'));
  assert.ok(event.includes('LOCATION:Studio'));
});

test('URL payload adds a scheme only when one is missing', () => {
  assert.equal(urlPayload('example.com/page'), 'https://example.com/page');
  assert.equal(urlPayload('https://example.com'), 'https://example.com');
  assert.equal(urlPayload('mailto:x@y.z'), 'mailto:x@y.z');
  assert.equal(urlPayload('   '), '');
});

test('escaping helpers cover the documented characters', () => {
  assert.equal(escapeWifi('a;b,c:d"e\\f'), 'a\\;b\\,c\\:d\\"e\\\\f');
  assert.equal(escapeVCard('a,b;c\nd\\e'), 'a\\,b\\;c\\nd\\\\e');
});
