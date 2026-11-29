// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for date-calculator: difference between two dates, or a date shifted by an amount.
// All arithmetic is calendar arithmetic on the dates you type; nothing is sent anywhere.
import { useEffect, useState } from 'react';
import {
  breakdown,
  businessDaysBetween,
  formatIso,
  parseDate,
  shift,
  weeksAndDays,
} from './dates';

type Mode = 'between' | 'add';

const today = formatIso({
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
  day: new Date().getDate(),
});

export default function Tool() {
  const [mode, setMode] = useState<Mode>('between');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [years, setYears] = useState('0');
  const [months, setMonths] = useState('0');
  const [days, setDays] = useState('1');
  const [weeks, setWeeks] = useState('0');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const from = parseDate(start);
  const to = parseDate(end);
  const difference = from && to ? breakdown(from, to) : null;
  const amount = { years: Number(years) || 0, months: Number(months) || 0, weeks: Number(weeks) || 0, days: Number(days) || 0 };
  const moved = from ? shift(from, amount) : null;

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="date-mode">
            What do you want to know?
          </label>
          <select id="date-mode" className="select" value={mode} disabled={!ready} onChange={(event) => setMode(event.target.value as Mode)}>
            <option value="between">Time between two dates</option>
            <option value="add">Add or subtract time</option>
          </select>
        </div>

        {mode === 'between' ? (
          <div className="field-row">
            <div className="field">
              <label className="field__label" htmlFor="date-start">
                First date
              </label>
              <input id="date-start" className="input" type="date" value={start} disabled={!ready} onChange={(event) => setStart(event.target.value)} />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="date-end">
                Second date
              </label>
              <input id="date-end" className="input" type="date" value={end} disabled={!ready} onChange={(event) => setEnd(event.target.value)} />
            </div>
          </div>
        ) : (
          <>
            <div className="field">
              <label className="field__label" htmlFor="date-shift-start">
                Starting date
              </label>
              <input id="date-shift-start" className="input" type="date" value={start} disabled={!ready} onChange={(event) => setStart(event.target.value)} />
            </div>
            <div className="field-row">
              <div className="field">
                <label className="field__label" htmlFor="date-shift-years">
                  Years
                </label>
                <input id="date-shift-years" className="input" inputMode="numeric" value={years} disabled={!ready} onChange={(event) => setYears(event.target.value)} />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="date-shift-months">
                  Months
                </label>
                <input id="date-shift-months" className="input" inputMode="numeric" value={months} disabled={!ready} onChange={(event) => setMonths(event.target.value)} />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="date-shift-weeks">
                  Weeks
                </label>
                <input id="date-shift-weeks" className="input" inputMode="numeric" value={weeks} disabled={!ready} onChange={(event) => setWeeks(event.target.value)} />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="date-shift-days">
                  Days
                </label>
                <input id="date-shift-days" className="input" inputMode="numeric" value={days} disabled={!ready} onChange={(event) => setDays(event.target.value)} />
              </div>
            </div>
            <p className="muted">Negative numbers go backwards: -1 month is last month.</p>
          </>
        )}
      </div>

      <p className="status" role="status" aria-live="polite">
        {mode === 'between' && !difference && 'Choose two dates to see the difference.'}
        {mode === 'between' && difference && `${difference.totalDays} days between the two dates.`}
        {mode === 'add' && !moved && 'Choose a starting date.'}
        {mode === 'add' && moved && `The new date is ${formatIso(moved)}.`}
      </p>

      {mode === 'between' && difference && from && to && (
        <div className="card stack" aria-label="Date difference">
          <p className="readability-score" id="date-days">
            {difference.totalDays.toLocaleString('en-US')} <span className="readability-scale">days</span>
          </p>
          <dl className="stat-grid">
            <div>
              <dt>Calendar</dt>
              <dd>
                {difference.parts.years} y {difference.parts.months} m {difference.parts.days} d
              </dd>
            </div>
            <div>
              <dt>Weeks and days</dt>
              <dd>
                {weeksAndDays(difference.totalDays).weeks} w {weeksAndDays(difference.totalDays).days} d
              </dd>
            </div>
            <div>
              <dt>Weekdays (Mon–Fri)</dt>
              <dd>{businessDaysBetween(from, to).toLocaleString('en-US')}</dd>
            </div>
            <div>
              <dt>Direction</dt>
              <dd>{difference.sign === 1 ? 'second date is later' : 'second date is earlier'}</dd>
            </div>
          </dl>
        </div>
      )}

      {mode === 'add' && moved && (
        <div className="card stack" aria-label="New date">
          <p className="readability-score" id="date-result">
            {formatIso(moved)}
          </p>
          <p className="muted">
            From {start} shifted by {amount.years} y, {amount.months} m, {amount.weeks} w, {amount.days} d. When the
            target month is shorter, the day is clamped to its last day.
          </p>
        </div>
      )}
    </div>
  );
}
