// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for uuid-generator: a batch of v4 identifiers, formatted as asked, made from local randomness.
import { useEffect, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { makeUuids, MAX_UUIDS, type UuidFormat } from './uuid';

export default function Tool() {
  const [count, setCount] = useState(5);
  const [format, setFormat] = useState<UuidFormat>('lower');
  const [values, setValues] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  function generate() {
    setValues(makeUuids({ count, format }));
    setNotice('');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(values.join('\n'));
      setNotice('Copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; select the list and copy it.');
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="uuid-count">
              How many (1–{MAX_UUIDS})
            </label>
            <input
              id="uuid-count"
              className="input"
              type="number"
              min={1}
              max={MAX_UUIDS}
              value={count}
              onChange={(event) => setCount(Number(event.target.value))}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="uuid-format">
              Format
            </label>
            <select id="uuid-format" className="select" value={format} onChange={(event) => setFormat(event.target.value as UuidFormat)}>
              <option value="lower">Lowercase with hyphens</option>
              <option value="upper">Uppercase with hyphens</option>
              <option value="compact">No hyphens (32 characters)</option>
            </select>
          </div>
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready} onClick={generate}>
            Generate
          </button>
          <button type="button" className="btn btn--secondary" disabled={values.length === 0} onClick={() => void copy()}>
            Copy all
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={values.length === 0}
            onClick={() => downloadBlob(bytesToBlob(new TextEncoder().encode(`${values.join('\n')}\n`), 'text/plain;charset=utf-8'), 'uuids.txt')}
          >
            Download .txt
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={values.length === 0}
            onClick={() => {
              setValues([]);
              setNotice('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {values.length === 0 && 'Nothing generated yet.'}
        {values.length > 0 && `${values.length} version 4 UUID${values.length === 1 ? '' : 's'} generated.`}
        {notice && ` ${notice}`}
      </p>

      {values.length > 0 && (
        <section className="card stack" aria-labelledby="uuid-result">
          <h2 id="uuid-result">Your identifiers</h2>
          <div className="field">
            <label className="field__label" htmlFor="uuid-output">
              One per line
            </label>
            <textarea id="uuid-output" className="textarea textarea--mono" rows={Math.min(12, values.length + 1)} value={values.join('\n')} readOnly />
          </div>
          <p className="muted">
            Version 4 means random: {values.length > 1 ? 'these' : 'this one'} came from the browser&apos;s cryptographic
            generator, not from a counter or a clock. Nothing is sent anywhere and nothing is stored.
          </p>
        </section>
      )}
    </div>
  );
}
