// SPDX-License-Identifier: AGPL-3.0-or-later
// The content half of the QR generator: pick a kind, fill in its fields, and get the exact
// payload string a scanner expects.
import {
  contactPayload,
  emailPayload,
  eventPayload,
  geoPayload,
  smsPayload,
  urlPayload,
  wifiPayload,
  type PayloadKind,
} from './payloads';

export type FieldMap = Record<string, string>;

export const KINDS: { id: PayloadKind; label: string }[] = [
  { id: 'url', label: 'Link' },
  { id: 'text', label: 'Text' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'contact', label: 'Contact' },
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone' },
  { id: 'sms', label: 'SMS' },
  { id: 'geo', label: 'Location' },
  { id: 'event', label: 'Event' },
];

export function defaultFields(): FieldMap {
  return {
    url: 'https://opendrawer.app/',
    text: '',
    ssid: '',
    password: '',
    security: 'WPA',
    hidden: 'false',
    to: '',
    subject: '',
    body: '',
    number: '',
    message: '',
    latitude: '',
    longitude: '',
    place: '',
    firstName: '',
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
    eventTitle: '',
    location: '',
    description: '',
    startDate: '',
    startTime: '09:00',
    endDate: '',
    endTime: '10:00',
  };
}

/** Builds the payload for the chosen kind from the field map. */
export function buildPayload(kind: PayloadKind, fields: FieldMap): string {
  const value = (key: string): string => fields[key] ?? '';
  switch (kind) {
    case 'url':
      return urlPayload(value('url'));
    case 'text':
      return value('text');
    case 'wifi':
      return wifiPayload({
        ssid: value('ssid'),
        password: value('password'),
        security: (value('security') || 'WPA') as 'WPA' | 'WEP' | 'nopass' | 'WPA3',
        hidden: value('hidden') === 'true',
      });
    case 'email':
      return emailPayload({ to: value('to'), subject: value('subject'), body: value('body') });
    case 'phone':
      return `tel:${value('number').replace(/[^\d+]/g, '')}`;
    case 'sms':
      return smsPayload({ number: value('number'), message: value('message') });
    case 'geo':
      return geoPayload({ latitude: value('latitude'), longitude: value('longitude'), label: value('place') });
    case 'contact':
      return contactPayload({
        firstName: value('firstName'),
        lastName: value('lastName'),
        organisation: value('organisation'),
        title: value('title'),
        phone: value('phone'),
        email: value('email'),
        website: value('website'),
        street: value('street'),
        city: value('city'),
        postcode: value('postcode'),
        country: value('country'),
        note: value('note'),
      });
    case 'event':
      return eventPayload({
        title: value('eventTitle'),
        location: value('location'),
        description: value('description'),
        startDate: value('startDate'),
        startTime: value('startTime'),
        endDate: value('endDate'),
        endTime: value('endTime'),
      });
    default:
      return '';
  }
}

function Input({
  id,
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  hint?: string;
}) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="input"
        type={type}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint && <p className="field__hint">{hint}</p>}
    </div>
  );
}

export function ContentForm({
  kind,
  fields,
  onChange,
  disabled,
}: {
  kind: PayloadKind;
  fields: FieldMap;
  onChange: (patch: FieldMap) => void;
  disabled: boolean;
}) {
  const set = (key: string) => (value: string) => onChange({ [key]: value });
  const value = (key: string): string => fields[key] ?? '';

  if (disabled) return <p className="field__hint">Loading the form…</p>;

  if (kind === 'url') {
    return <Input id="qr-url" label="Link" value={value('url')} onChange={set('url')} placeholder="example.com or https://…" hint="A missing https:// is added for you." />;
  }
  if (kind === 'text') {
    return (
      <div className="field">
        <label className="field__label" htmlFor="qr-text">
          Text
        </label>
        <textarea id="qr-text" className="textarea" rows={4} value={value('text')} onChange={(event) => set('text')(event.target.value)} />
      </div>
    );
  }
  if (kind === 'wifi') {
    return (
      <>
        <Input id="qr-ssid" label="Network name (SSID)" value={value('ssid')} onChange={set('ssid')} />
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="qr-security">
              Security
            </label>
            <select id="qr-security" className="select" value={value('security')} onChange={(event) => set('security')(event.target.value)}>
              <option value="WPA">WPA / WPA2 / WPA3</option>
              <option value="WEP">WEP (old)</option>
              <option value="nopass">Open, no password</option>
            </select>
          </div>
          {value('security') !== 'nopass' && (
            <Input id="qr-password" label="Password" value={value('password')} onChange={set('password')} />
          )}
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={value('hidden') === 'true'} onChange={(event) => set('hidden')(String(event.target.checked))} />
          Hide the network name (it is not broadcast)
        </label>
        <p className="field__hint">The password is written into the code itself — anyone who scans it sees it.</p>
      </>
    );
  }
  if (kind === 'contact') {
    return (
      <>
        <div className="field-row">
          <Input id="qr-first" label="First name" value={value('firstName')} onChange={set('firstName')} />
          <Input id="qr-last" label="Last name" value={value('lastName')} onChange={set('lastName')} />
        </div>
        <div className="field-row">
          <Input id="qr-org" label="Organisation" value={value('organisation')} onChange={set('organisation')} />
          <Input id="qr-role" label="Job title" value={value('title')} onChange={set('title')} />
        </div>
        <div className="field-row">
          <Input id="qr-phone" label="Phone" value={value('phone')} onChange={set('phone')} type="tel" />
          <Input id="qr-email" label="Email" value={value('email')} onChange={set('email')} type="email" />
        </div>
        <Input id="qr-site" label="Website" value={value('website')} onChange={set('website')} placeholder="example.com" />
        <div className="field-row">
          <Input id="qr-street" label="Street" value={value('street')} onChange={set('street')} />
          <Input id="qr-city" label="City" value={value('city')} onChange={set('city')} />
        </div>
        <div className="field-row">
          <Input id="qr-postcode" label="Postcode" value={value('postcode')} onChange={set('postcode')} />
          <Input id="qr-country" label="Country" value={value('country')} onChange={set('country')} />
        </div>
        <Input id="qr-note" label="Note" value={value('note')} onChange={set('note')} />
      </>
    );
  }
  if (kind === 'email') {
    return (
      <>
        <Input id="qr-to" label="To" value={value('to')} onChange={set('to')} type="email" />
        <Input id="qr-subject" label="Subject" value={value('subject')} onChange={set('subject')} />
        <Input id="qr-body" label="Body" value={value('body')} onChange={set('body')} />
      </>
    );
  }
  if (kind === 'phone') {
    return <Input id="qr-tel" label="Phone number" value={value('number')} onChange={set('number')} type="tel" hint="Keep the country code, for example +44…" />;
  }
  if (kind === 'sms') {
    return (
      <>
        <Input id="qr-sms-number" label="Phone number" value={value('number')} onChange={set('number')} type="tel" />
        <Input id="qr-sms-message" label="Message" value={value('message')} onChange={set('message')} />
      </>
    );
  }
  if (kind === 'geo') {
    return (
      <>
        <div className="field-row">
          <Input id="qr-lat" label="Latitude" value={value('latitude')} onChange={set('latitude')} placeholder="51.5007" />
          <Input id="qr-lng" label="Longitude" value={value('longitude')} onChange={set('longitude')} placeholder="-0.1246" />
        </div>
        <Input id="qr-place" label="Label" value={value('place')} onChange={set('place')} placeholder="Optional name for the pin" />
      </>
    );
  }
  return (
    <>
      <Input id="qr-event-title" label="Event" value={value('eventTitle')} onChange={set('eventTitle')} />
      <div className="field-row">
        <Input id="qr-start-date" label="Start date" value={value('startDate')} onChange={set('startDate')} type="date" />
        <Input id="qr-start-time" label="Start time" value={value('startTime')} onChange={set('startTime')} type="time" />
      </div>
      <div className="field-row">
        <Input id="qr-end-date" label="End date" value={value('endDate')} onChange={set('endDate')} type="date" />
        <Input id="qr-end-time" label="End time" value={value('endTime')} onChange={set('endTime')} type="time" />
      </div>
      <Input id="qr-location" label="Where" value={value('location')} onChange={set('location')} />
      <Input id="qr-description" label="Description" value={value('description')} onChange={set('description')} />
    </>
  );
}
