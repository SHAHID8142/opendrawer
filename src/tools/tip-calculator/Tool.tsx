// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for tip-calculator: bill, tip percent, people, and optionally round each share up.
import { useEffect, useState } from 'react';
import { splitTip } from './tip';

const PRESETS = [10, 15, 18, 20];
const SYMBOLS = ['$', '€', '£', '₹', '৳', '¥', '₦', 'R', 'A$'];

function amount(value: number, symbol: string): string {
  return `${symbol}${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function Tool() {
  const [bill, setBill] = useState('60');
  const [tipPercent, setTipPercent] = useState('15');
  const [people, setPeople] = useState('2');
  const [roundUp, setRoundUp] = useState(false);
  const [symbol, setSymbol] = useState('$');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const outcome = splitTip({
    bill: Number(bill),
    tipPercent: Number(tipPercent),
    people: Number(people),
    roundUp,
  });
  const result = outcome.ok ? outcome.result : null;

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="tip-bill">
              Bill before tip
            </label>
            <input id="tip-bill" className="input" inputMode="decimal" value={bill} disabled={!ready} onChange={(event) => setBill(event.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="tip-symbol">
              Currency
            </label>
            <select id="tip-symbol" className="select" value={symbol} disabled={!ready} onChange={(event) => setSymbol(event.target.value)}>
              {SYMBOLS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="tip-people">
              People
            </label>
            <input id="tip-people" className="input" inputMode="numeric" value={people} disabled={!ready} onChange={(event) => setPeople(event.target.value)} />
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="tip-percent">
            Tip percent
          </label>
          <input id="tip-percent" className="input" inputMode="decimal" value={tipPercent} disabled={!ready} onChange={(event) => setTipPercent(event.target.value)} />
        </div>
        <div className="transform-actions">
          {PRESETS.map((preset) => (
            <button key={preset} type="button" className="btn btn--secondary" aria-pressed={Number(tipPercent) === preset} disabled={!ready} onClick={() => setTipPercent(String(preset))}>
              {preset}%
            </button>
          ))}
        </div>

        <label className="checkbox">
          <input type="checkbox" checked={roundUp} disabled={!ready} onChange={(event) => setRoundUp(event.target.checked)} />
          Round each person&apos;s share up to the next whole {symbol}
        </label>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!outcome.ok && 'The split could not be calculated. The reason is below.'}
        {result && `${amount(result.perPerson, symbol)} per person, ${amount(result.total, symbol)} in total.`}
      </p>

      {!outcome.ok && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{outcome.message}</p>
        </div>
      )}

      {result && (
        <div className="card stack" aria-label="Tip result">
          <p className="readability-score" id="tip-per-person">
            {amount(result.perPerson, symbol)} <span className="readability-scale">per person</span>
          </p>
          <dl className="stat-grid">
            <div>
              <dt>Tip</dt>
              <dd>{amount(result.tip, symbol)}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>{amount(result.total, symbol)}</dd>
            </div>
            <div>
              <dt>People</dt>
              <dd>{Number(people) || 0}</dd>
            </div>
            <div>
              <dt>Paid after rounding</dt>
              <dd>{result.roundedTotal === null ? 'Not rounded' : `${amount(result.roundedTotal, symbol)} (+${amount(result.roundingExtra ?? 0, symbol)})`}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
