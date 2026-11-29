// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for time-zone: a wall-clock time in one zone, shown in another, using the browser's
// own time-zone data. Nothing is looked up online.
import { useEffect, useState } from 'react';
import { convertZone, ZONES } from './zones';

const today = new Date();

export default function Tool() {
  const [date, setDate] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
  );
  const [time, setTime] = useState('09:00');
  const [fromZone, setFromZone] = useState('Asia/Dhaka');
  const [toZone, setToZone] = useState('Europe/London');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const clock = /^(\d{1,2}):(\d{2})$/.exec(time);
  const wall =
    parts && clock
      ? {
          year: Number(parts[1]),
          month: Number(parts[2]),
          day: Number(parts[3]),
          hour: Number(clock[1]),
          minute: Number(clock[2]),
        }
      : null;
  const outcome = wall ? convertZone(wall, fromZone, toZone) : { ok: false as const, message: 'Choose a date and a time.' };

  function swap() {
    setFromZone(toZone);
    setToZone(fromZone);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="zone-date">
              Date
            </label>
            <input id="zone-date" className="input" type="date" value={date} disabled={!ready} onChange={(event) => setDate(event.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="zone-time">
              Time
            </label>
            <input id="zone-time" className="input" type="time" value={time} disabled={!ready} onChange={(event) => setTime(event.target.value)} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="zone-from">
              From zone
            </label>
            <select id="zone-from" className="select" value={fromZone} disabled={!ready} onChange={(event) => setFromZone(event.target.value)}>
              {ZONES.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="zone-to">
              To zone
            </label>
            <select id="zone-to" className="select" value={toZone} disabled={!ready} onChange={(event) => setToZone(event.target.value)}>
              {ZONES.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--secondary" disabled={!ready} onClick={swap}>
            Swap zones
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!outcome.ok && 'The time could not be converted. The reason is below.'}
        {outcome.ok && `${outcome.text} in ${toZone.replace(/_/g, ' ')}.`}
      </p>

      {!outcome.ok && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{outcome.message}</p>
        </div>
      )}

      {outcome.ok && (
        <div className="card stack" aria-label="Converted time">
          <p className="readability-score" id="zone-result">
            {outcome.text}
          </p>
          <p className="muted">{outcome.utc}</p>
          <p className="muted">
            Daylight saving is applied by your browser&apos;s own zone database for that date. Times inside a
            spring-forward gap use the offset before the change.
          </p>
        </div>
      )}
    </div>
  );
}
