// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for csv-to-xlsx: a table in, a real workbook out.
import { useEffect, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { csvToXlsx } from './engine';
import type { Delimiter } from '../../lib/csv';

export default function Tool() {
  const [text, setText] = useState('');
  const [delimiter, setDelimiter] = useState<Delimiter>('comma');
  const [sheetName, setSheetName] = useState('Sheet1');
  const [fileName, setFileName] = useState('table');
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ rows: number; columns: number; bytes: Uint8Array } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function load(file: File) {
    setText(await file.text());
    setFileName(file.name.replace(/\.[^.]+$/, '') || 'table');
    setDone(null);
    setError('');
    if (/\.(tsv|tab)$/i.test(file.name)) setDelimiter('tab');
  }

  function run() {
    const result = csvToXlsx(text, { delimiter, sheetName });
    if (!result.ok) {
      setError(result.message);
      setDone(null);
      return;
    }
    setError('');
    setDone({ rows: result.rows, columns: result.columns, bytes: result.bytes });
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="csv-source">
            Paste a table, or open a file
          </label>
          <textarea
            id="csv-source"
            className="textarea textarea--mono"
            rows={9}
            value={text}
            disabled={!ready}
            spellCheck={false}
            placeholder={'name,qty\nBolt,4\nNut,9'}
            onChange={(event) => {
              setText(event.target.value);
              setDone(null);
            }}
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="csv-file">
              File
            </label>
            <input
              id="csv-file"
              className="input"
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain"
              disabled={!ready}
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                if (chosen) void load(chosen);
              }}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="csv-delimiter2">
              Separator
            </label>
            <select id="csv-delimiter2" className="select" value={delimiter} onChange={(event) => setDelimiter(event.target.value as Delimiter)}>
              <option value="comma">Comma</option>
              <option value="semicolon">Semicolon</option>
              <option value="tab">Tab</option>
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="csv-sheet">
              Sheet name
            </label>
            <input id="csv-sheet" className="input" value={sheetName} maxLength={31} onChange={(event) => setSheetName(event.target.value)} />
          </div>
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || text.trim() === ''} onClick={run}>
            Convert to .xlsx
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={text === ''}
            onClick={() => {
              setText('');
              setDone(null);
              setError('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {text.trim() === '' && 'No table yet. Paste CSV or open a file.'}
        {error && 'The table was not converted. The reason is below.'}
        {done && `${done.rows} rows and ${done.columns} columns written.`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {done && (
        <section className="card stack" aria-labelledby="csv-to-xlsx-result">
          <h2 id="csv-to-xlsx-result">Your workbook</h2>
          <p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => downloadBlob(bytesToBlob(done.bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), `${fileName}.xlsx`)}
            >
              Download {fileName}.xlsx
            </button>
          </p>
          <p className="muted">
            Numbers stay numbers, everything else is text, and leading zeros are kept. The first row is not turned into a
            header row, so nothing is renamed or reformatted.
          </p>
        </section>
      )}
    </div>
  );
}
