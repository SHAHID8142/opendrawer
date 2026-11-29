// SPDX-License-Identifier: AGPL-3.0-or-later
// QR payload builders for the common content types. Each one produces the exact string a
// scanner expects, with the escaping rules the formats demand. Pure and unit-tested.

export type PayloadKind =
  | 'url'
  | 'text'
  | 'wifi'
  | 'email'
  | 'phone'
  | 'sms'
  | 'geo'
  | 'contact'
  | 'event';

export interface WifiFields {
  ssid: string;
  password: string;
  /** WPA, WEP, nopass (open network) or WPA3. */
  security: 'WPA' | 'WEP' | 'nopass' | 'WPA3';
  hidden: boolean;
}

export interface EmailFields {
  to: string;
  subject: string;
  body: string;
}

export interface SmsFields {
  number: string;
  message: string;
}

export interface GeoFields {
  latitude: string;
  longitude: string;
  label: string;
}

export interface ContactFields {
  firstName: string;
  lastName: string;
  organisation: string;
  title: string;
  phone: string;
  email: string;
  website: string;
  street: string;
  city: string;
  postcode: string;
  country: string;
  note: string;
}

export interface EventFields {
  title: string;
  location: string;
  description: string;
  /** yyyy-mm-dd */
  startDate: string;
  /** HH:mm, 24-hour */
  startTime: string;
  endDate: string;
  endTime: string;
}

/** Escapes the characters that separate fields in the WIFI: payload. */
export function escapeWifi(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

/** Escapes a vCard / vCalendar text value: backslash, semicolon, comma and newlines. */
export function escapeVCard(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function encodeQuery(value: string): string {
  return encodeURIComponent(value);
}

export function wifiPayload(fields: WifiFields): string {
  const parts = [`T:${fields.security}`, `S:${escapeWifi(fields.ssid)}`];
  // An open network has no password field at all; adding one confuses some scanners.
  if (fields.security !== 'nopass' && fields.password !== '') parts.push(`P:${escapeWifi(fields.password)}`);
  if (fields.hidden) parts.push('H:true');
  return `WIFI:${parts.join(';')};;`;
}

export function emailPayload(fields: EmailFields): string {
  const params: string[] = [];
  if (fields.subject !== '') params.push(`subject=${encodeQuery(fields.subject)}`);
  if (fields.body !== '') params.push(`body=${encodeQuery(fields.body)}`);
  const base = `mailto:${fields.to.trim()}`;
  return params.length > 0 ? `${base}?${params.join('&')}` : base;
}

export function smsPayload(fields: SmsFields): string {
  const number = fields.number.replace(/[^\d+]/g, '');
  return fields.message === '' ? `SMSTO:${number}` : `SMSTO:${number}:${fields.message}`;
}

export function geoPayload(fields: GeoFields): string {
  const base = `geo:${fields.latitude.trim()},${fields.longitude.trim()}`;
  return fields.label.trim() === '' ? base : `${base}?q=${fields.latitude.trim()},${fields.longitude.trim()}(${encodeQuery(fields.label.trim())})`;
}

/** vCard 3.0: the version every phone address book still reads. */
export function contactPayload(fields: ContactFields): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  const fullName = [fields.firstName, fields.lastName].map((part) => part.trim()).filter(Boolean).join(' ');
  lines.push(`N:${escapeVCard(fields.lastName.trim())};${escapeVCard(fields.firstName.trim())};;;`);
  lines.push(`FN:${escapeVCard(fullName)}`);
  if (fields.organisation.trim() !== '') lines.push(`ORG:${escapeVCard(fields.organisation.trim())}`);
  if (fields.title.trim() !== '') lines.push(`TITLE:${escapeVCard(fields.title.trim())}`);
  if (fields.phone.trim() !== '') lines.push(`TEL;TYPE=CELL:${escapeVCard(fields.phone.trim())}`);
  if (fields.email.trim() !== '') lines.push(`EMAIL;TYPE=INTERNET:${escapeVCard(fields.email.trim())}`);
  if (fields.website.trim() !== '') lines.push(`URL:${escapeVCard(fields.website.trim())}`);
  if (fields.street.trim() !== '' || fields.city.trim() !== '' || fields.postcode.trim() !== '' || fields.country.trim() !== '') {
    lines.push(
      `ADR;TYPE=WORK:;;${escapeVCard(fields.street.trim())};${escapeVCard(fields.city.trim())};;${escapeVCard(fields.postcode.trim())};${escapeVCard(fields.country.trim())}`,
    );
  }
  if (fields.note.trim() !== '') lines.push(`NOTE:${escapeVCard(fields.note.trim())}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

/** iCalendar event without a time zone, so the phone books it at that wall-clock time. */
export function eventPayload(fields: EventFields): string {
  const stamp = (date: string, time: string): string =>
    `${date.replace(/-/g, '')}T${time.replace(':', '')}00`.replace(/^(\d{8}T\d{6})/, '$1');
  const lines = ['BEGIN:VEVENT'];
  if (fields.title.trim() !== '') lines.push(`SUMMARY:${escapeVCard(fields.title.trim())}`);
  if (fields.startDate !== '') lines.push(`DTSTART:${stamp(fields.startDate, fields.startTime || '09:00')}`);
  if (fields.endDate !== '') lines.push(`DTEND:${stamp(fields.endDate, fields.endTime || '10:00')}`);
  if (fields.location.trim() !== '') lines.push(`LOCATION:${escapeVCard(fields.location.trim())}`);
  if (fields.description.trim() !== '') lines.push(`DESCRIPTION:${escapeVCard(fields.description.trim())}`);
  lines.push('END:VEVENT');
  return lines.join('\n');
}

export function urlPayload(url: string): string {
  const trimmed = url.trim();
  if (trimmed === '') return '';
  // A bare domain is still a URL to a scanner, but the scheme makes it reliable.
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
