// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for loan-calculator: amount, rate and term in, monthly payment and interest out.
import { useEffect, useState } from 'react';
import { money, summariseLoan } from './loan';

const SYMBOLS = ['$', '€', '£', '₹', '৳', '¥', '₦', 'R', 'A$'];

export default function Tool() {
  const [principal, setPrincipal] = useState('200000');
  const [rate, setRate] = useState('6.5');
  const [years, setYears] = useState('20');
  const [symbol, setSymbol] = useState('$');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const months = Math.round((Number(years) || 0) * 12);
  const outcome = summariseLoan({ principal: Number(principal.replace(/,/g, '')), annualRate: Number(rate), months });
  const summary = outcome.ok ? outcome.summary : null;

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="loan-principal">
              Amount borrowed
            </label>
            <input
              id="loan-principal"
              className="input"
              inputMode="decimal"
              value={principal}
              disabled={!ready}
              onChange={(event) => setPrincipal(event.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="loan-symbol">
              Currency
            </label>
            <select id="loan-symbol" className="select" value={symbol} disabled={!ready} onChange={(event) => setSymbol(event.target.value)}>
              {SYMBOLS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="loan-rate">
              Interest rate (% per year)
            </label>
            <input id="loan-rate" className="input" inputMode="decimal" value={rate} disabled={!ready} onChange={(event) => setRate(event.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="loan-years">
              Term in years
            </label>
            <input id="loan-years" className="input" inputMode="decimal" value={years} disabled={!ready} onChange={(event) => setYears(event.target.value)} />
          </div>
        </div>
        <p className="muted">{months > 0 ? `${months} monthly payments.` : 'Enter a term in years.'}</p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!outcome.ok && 'The loan could not be calculated. The reason is below.'}
        {outcome.ok && `${money(outcome.summary.monthlyPayment, symbol)} a month for ${outcome.summary.months} months.`}
      </p>

      {!outcome.ok && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{outcome.message}</p>
        </div>
      )}

      {summary && (
        <div className="card stack" aria-label="Loan result">
          <p className="readability-score" id="loan-payment">
            {money(summary.monthlyPayment, symbol)} <span className="readability-scale">per month</span>
          </p>
          <dl className="stat-grid">
            <div>
              <dt>Total interest</dt>
              <dd>{money(summary.totalInterest, symbol)}</dd>
            </div>
            <div>
              <dt>Total paid</dt>
              <dd>{money(summary.totalPaid, symbol)}</dd>
            </div>
            <div>
              <dt>Interest share</dt>
              <dd>{Math.round((summary.totalInterest / summary.totalPaid) * 100)}%</dd>
            </div>
            <div>
              <dt>Payments</dt>
              <dd>{summary.months}</dd>
            </div>
          </dl>
          <details>
            <summary>Year by year</summary>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Year</th>
                    <th scope="col">Paid so far</th>
                    <th scope="col">Interest so far</th>
                    <th scope="col">Balance left</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.years.map((row) => (
                    <tr key={row.year}>
                      <th scope="row">{row.year}</th>
                      <td>{money(row.paid, symbol)}</td>
                      <td>{money(row.interest, symbol)}</td>
                      <td>{money(row.balance, symbol)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
