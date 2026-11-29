// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for password-generator: options on top, the passwords below, and a copy button that
// says when the browser refused the clipboard.
import { useEffect, useState } from 'react';
import { generatePasswords, MAX_COUNT, MAX_LENGTH, MIN_LENGTH, strengthLabel, type PasswordOptions } from './passwords';

const DEFAULTS: PasswordOptions = {
  length: 20,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  avoidAmbiguous: false,
  count: 3,
};

export default function Tool() {
  const [options, setOptions] = useState<PasswordOptions>(DEFAULTS);
  const [result, setResult] = useState<{ passwords: string[]; alphabetSize: number; bits: number } | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    const first = generatePasswords(DEFAULTS);
    if (first.ok) setResult(first);
  }, []);

  function update(patch: Partial<PasswordOptions>) {
    const next = { ...options, ...patch };
    setOptions(next);
    setResult(null);
    setError('');
    setNotice('');
  }

  function run() {
    const outcome = generatePasswords(options);
    if (!outcome.ok) {
      setError(outcome.message);
      setResult(null);
      return;
    }
    setError('');
    setResult(outcome);
    setNotice('');
  }

  async function copyAll() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.passwords.join('\n'));
      setNotice('All passwords copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; select a password and copy it.');
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="password-length">
              Length ({MIN_LENGTH}–{MAX_LENGTH})
            </label>
            <input
              id="password-length"
              className="input"
              type="number"
              min={MIN_LENGTH}
              max={MAX_LENGTH}
              value={options.length}
              disabled={!ready}
              onChange={(event) => update({ length: Number(event.target.value) })}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="password-count">
              How many (1–{MAX_COUNT})
            </label>
            <input
              id="password-count"
              className="input"
              type="number"
              min={1}
              max={MAX_COUNT}
              value={options.count}
              disabled={!ready}
              onChange={(event) => update({ count: Number(event.target.value) })}
            />
          </div>
        </div>

        <div className="field">
          <span className="field__label">Characters to include</span>
          <label className="checkbox">
            <input type="checkbox" checked={options.lowercase} disabled={!ready} onChange={(event) => update({ lowercase: event.target.checked })} />
            Lowercase a–z
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={options.uppercase} disabled={!ready} onChange={(event) => update({ uppercase: event.target.checked })} />
            Uppercase A–Z
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={options.digits} disabled={!ready} onChange={(event) => update({ digits: event.target.checked })} />
            Digits 0–9
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={options.symbols} disabled={!ready} onChange={(event) => update({ symbols: event.target.checked })} />
            Symbols !#$%&amp;*+-=?@^_~
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={options.avoidAmbiguous} disabled={!ready} onChange={(event) => update({ avoidAmbiguous: event.target.checked })} />
            Skip look-alike characters (l, I, 1, O, 0, o)
          </label>
        </div>

        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready} onClick={run}>
            Make passwords
          </button>
          <button type="button" className="btn btn--secondary" disabled={!result} onClick={() => void copyAll()}>
            Copy all
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {error || (result ? `${result.alphabetSize} possible characters per position. ${notice}` : 'Set the options and make a password.')}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {result && (
        <section className="card stack" aria-labelledby="password-result-heading">
          <h2 id="password-result-heading">Your passwords</h2>
          <ul className="password-list">
            {result.passwords.map((password, index) => (
              <li key={`${password}-${index}`}>
                <code className="password-value">{password}</code>
              </li>
            ))}
          </ul>
          <p className="muted">
            About {Math.round(result.bits)} bits of entropy — {strengthLabel(result.bits)}. Generated by your browser&apos;s
            cryptographic random generator and shown once; this page stores nothing.
          </p>
          <p className="muted">
            A password is only as safe as where you keep it. Use a password manager, and never reuse this one on another
            site.
          </p>
        </section>
      )}
    </div>
  );
}
