// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for csv-json: one panel, a direction switch, a delimiter choice and the result with
// copy and download. Conversion is pure code in this tab.
import { useEffect, useRef, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { csvToJson, jsonToCsv, type Delimiter } from './convert';

type Direction = 'csv-to-json' | 'json-to-csv';
type Result =
  | { ok: true; text: string; rows: number; columns: number; warnings: { line: number; cells: number; expected: number }[] }
  | { ok: false; message: string }
  | null;

const DELIMITER_OPTIONS: { value: Delimiter; label: string }[] = [
  { value: 'comma', label: 'Comma (,)' },
  { value: 'semicolon', label: 'Semicolon (;)' },
  { value: 'tab', label: 'Tab' },
];

export default function Tool() {
  const [input, setInput] = useState('');
  const [direction, setDirection] = useState<Direction>('csv-to-json');
  const [delimiter, setDelimiter] = useState<Delimiter>('comma');
  const [header, setHeader] = useState(true);
  const [result, setResult] = useState<Result>(null);
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => setReady(true), []);
  const toCsv = direction === 'json-to-csv';

  function convert() {
    setNotice('');
    setResult(toCsv ? jsonToCsv(input, { delimiter }) : csvToJson(input, { delimiter, header }));
  }

  async function loadFile(file: File) {
    setInput(await file.text());
    setResult(null);
    setNotice('');
  }

  async function copy() {
    if (result === null || !result.ok) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setNotice('Copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; select the text and copy it.');
    }
  }

  function download() {
    if (result === null || !result.ok) return;
    const type = toCsv ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8';
    downloadBlob(bytesToBlob(new TextEncoder().encode(result.text), type), toCsv ? 'table.csv' : 'records.json');
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="csv-direction">
              Direction
            </label>
            <select
              id="csv-direction"
              className="select"
              value={direction}
              disabled={!ready}
              onChange={(event) => {
                setDirection(event.target.value as Direction);
                setResult(null);
              }}
            >
              <option value="csv-to-json">CSV → JSON</option>
              <option value="json-to-csv">JSON → CSV</option>
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="csv-delimiter">
              Separator
            </label>
            <select
              id="csv-delimiter"
              className="select"
              value={delimiter}
              disabled={!ready}
              onChange={(event) => {
                setDelimiter(event.target.value as Delimiter);
                setResult(null);
              }}
            >
              {DELIMITER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!toCsv && (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={header}
              disabled={!ready}
              onChange={(event) => {
                setHeader(event.target.checked);
                setResult(null);
              }}
            />
            The first row holds column names
          </label>
        )}

        <div className="field">
          <label className="field__label" htmlFor="csv-input">
            {toCsv ? 'Your JSON' : 'Your CSV'}
          </label>
          <textarea
            id="csv-input"
            className="textarea textarea--mono"
            rows={10}
            value={input}
            disabled={!ready}
            spellCheck={false}
            placeholder={toCsv ? '[{"name":"Bolt","qty":4}]' : 'name,qty\nBolt,4'}
            onChange={(event) => {
              setInput(event.target.value);
              setResult(null);
            }}
          />
        </div>

        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || input.trim() === ''} onClick={convert}>
            {toCsv ? 'Convert to CSV' : 'Convert to JSON'}
          </button>
          <button type="button" className="btn btn--secondary" disabled={!ready} onClick={() => fileRef.current?.click()}>
            Open a file
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={!ready || input === ''}
            onClick={() => {
              setInput('');
              setResult(null);
              setNotice('');
            }}
          >
            Clear
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={toCsv ? '.json,application/json,text/plain' : '.csv,text/csv,text/plain'}
            hidden
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              if (chosen) void loadFile(chosen);
            }}
          />
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {result === null && input === '' && 'No file yet. Paste a table or open a file to begin.'}
        {result === null && input !== '' && 'Ready to convert.'}
        {result !== null && !result.ok && 'The file was not converted. The reason is below.'}
        {result !== null && result.ok && `${result.rows} rows and ${result.columns} columns.`}
        {notice && ` ${notice}`}
      </p>

      {result !== null && !result.ok && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{result.message}</p>
        </div>
      )}

      {result !== null && result.ok && result.warnings.length > 0 && (
        <div className="note">
          <h2>Rows that do not match the column count</h2>
          <p>
            {result.warnings.length === 1 ? 'One row has' : `${result.warnings.length} rows have`} a different number of
            cells. Missing cells are filled with empty values; extra cells are dropped.
          </p>
          <ul>
            {result.warnings.slice(0, 5).map((warning) => (
              <li key={warning.line}>
                Line {warning.line}: {warning.cells} cells, expected {warning.expected}.
              </li>
            ))}
          </ul>
        </div>
      )}

      {result !== null && result.ok && (
        <section className="card stack" aria-labelledby="csv-result-heading">
          <h2 id="csv-result-heading">{toCsv ? 'CSV result' : 'JSON result'}</h2>
          <div className="field">
            <label className="field__label" htmlFor="csv-output">
              Result
            </label>
            <textarea id="csv-output" className="textarea textarea--mono" rows={12} value={result.text} readOnly spellCheck={false} />
          </div>
          <p className="cluster">
            <button type="button" className="btn btn--primary" onClick={() => void copy()}>
              Copy to clipboard
            </button>
            <button type="button" className="btn btn--secondary" onClick={download}>
              Download {toCsv ? '.csv' : '.json'}
            </button>
          </p>
        </section>
      )}
    </div>
  );
}
