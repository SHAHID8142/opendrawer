// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for json-format: paste or open a .json file, choose indentation, copy or download
// the result. Parsing and printing happen in the tab; nothing is uploaded.
import { useEffect, useRef, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { formatJson, MAX_JSON_CHARS, type JsonIndent } from './format';

const INDENTS: { value: string; label: string; indent: JsonIndent }[] = [
  { value: '2', label: '2 spaces', indent: 2 },
  { value: '4', label: '4 spaces', indent: 4 },
  { value: 'tab', label: 'Tab', indent: 'tab' },
  { value: 'min', label: 'Minified', indent: 0 },
];

type Outcome = { ok: true; text: string; stats: { keys: number; depth: number } } | { ok: false; message: string } | null;

export default function Tool() {
  const [input, setInput] = useState('');
  const [indentValue, setIndentValue] = useState('2');
  const [sortKeys, setSortKeys] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => setReady(true), []);

  function run() {
    setNotice('');
    const indent = INDENTS.find((item) => item.value === indentValue)?.indent ?? 2;
    setOutcome(formatJson(input, { indent, sortKeys }));
  }

  async function loadFile(file: File) {
    setInput(await file.text());
    setOutcome(null);
    setNotice('');
  }

  async function copy() {
    if (outcome === null || !outcome.ok) return;
    try {
      await navigator.clipboard.writeText(outcome.text);
      setNotice('Copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; select the text and copy it.');
    }
  }

  function download() {
    if (outcome === null || !outcome.ok) return;
    downloadBlob(bytesToBlob(new TextEncoder().encode(outcome.text), 'application/json;charset=utf-8'), 'formatted.json');
  }

  const before = new TextEncoder().encode(input).length;
  const after = outcome !== null && outcome.ok ? new TextEncoder().encode(outcome.text).length : null;

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="json-input">
            Your JSON
          </label>
          <textarea
            id="json-input"
            className="textarea textarea--mono"
            rows={12}
            value={input}
            disabled={!ready}
            spellCheck={false}
            placeholder={'{"orders":[{"id":1,"total":42}]}'}
            onChange={(event) => {
              setInput(event.target.value);
              setOutcome(null);
            }}
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="json-indent">
              Indentation
            </label>
            <select
              id="json-indent"
              className="select"
              value={indentValue}
              disabled={!ready}
              onChange={(event) => {
                setIndentValue(event.target.value);
                setOutcome(null);
              }}
            >
              {INDENTS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={sortKeys}
              disabled={!ready}
              onChange={(event) => {
                setSortKeys(event.target.checked);
                setOutcome(null);
              }}
            />
            Sort keys A–Z
          </label>
        </div>

        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || input.trim() === ''} onClick={run}>
            Format JSON
          </button>
          <button type="button" className="btn btn--secondary" disabled={!ready} onClick={() => fileRef.current?.click()}>
            Open a .json file
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={!ready || input === ''}
            onClick={() => {
              setInput('');
              setOutcome(null);
              setNotice('');
            }}
          >
            Clear
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json,text/plain"
            hidden
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              if (chosen) void loadFile(chosen);
            }}
          />
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {outcome === null && input === '' && 'No JSON yet. Paste a document or open a file.'}
        {outcome === null && input !== '' && `${before.toLocaleString('en-US')} characters ready to format.`}
        {outcome !== null && !outcome.ok && 'The JSON was not formatted. The reason is below.'}
        {outcome !== null && outcome.ok && `${outcome.stats.keys.toLocaleString('en-US')} keys, depth ${outcome.stats.depth}.`}
        {notice && ` ${notice}`}
      </p>

      {outcome !== null && !outcome.ok && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{outcome.message}</p>
        </div>
      )}

      {outcome !== null && outcome.ok && (
        <section className="card stack" aria-labelledby="json-result-heading">
          <h2 id="json-result-heading">Formatted JSON</h2>
          <p className="muted">
            {before.toLocaleString('en-US')} → {after === null ? '—' : after.toLocaleString('en-US')} characters. Keys keep
            their order unless you sort them.
          </p>
          <div className="field">
            <label className="field__label" htmlFor="json-output">
              Result
            </label>
            <textarea id="json-output" className="textarea textarea--mono" rows={12} value={outcome.text} readOnly spellCheck={false} />
          </div>
          <p className="cluster">
            <button type="button" className="btn btn--primary" onClick={() => void copy()}>
              Copy to clipboard
            </button>
            <button type="button" className="btn btn--secondary" onClick={download}>
              Download .json
            </button>
          </p>
        </section>
      )}
    </div>
  );
}
