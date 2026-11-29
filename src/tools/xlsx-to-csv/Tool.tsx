// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for xlsx-to-csv: one file in, one CSV per sheet out (zipped when there are several).
import { useEffect, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { zipStore } from '../../lib/zip';
import { xlsxToCsv, type XlsxCsvFile } from './engine';
import type { Delimiter } from '../../lib/csv';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [delimiter, setDelimiter] = useState<Delimiter>('comma');
  const [files, setFiles] = useState<XlsxCsvFile[] | null>(null);
  const [summary, setSummary] = useState<{ sheets: number; rows: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function run() {
    if (!file) return;
    setBusy(true);
    setError('');
    setFiles(null);
    const result = await xlsxToCsv(new Uint8Array(await file.arrayBuffer()), { delimiter });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setFiles(result.files);
    setSummary({ sheets: result.sheets, rows: result.rows });
  }

  function download() {
    if (!files || !file) return;
    const base = file.name.replace(/\.xlsx$/i, '') || 'workbook';
    if (files.length === 1) {
      const only = files[0]!;
      downloadBlob(bytesToBlob(new TextEncoder().encode(only.text), 'text/csv;charset=utf-8'), `${base}-${only.name}`);
      return;
    }
    const zip = zipStore(files.map((entry) => ({ name: entry.name, bytes: new TextEncoder().encode(entry.text) })));
    downloadBlob(zip, `${base}-csv.zip`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="xlsx-file">
              Choose a workbook
            </label>
            <input
              id="xlsx-file"
              className="input"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={!ready || busy}
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null;
                setFile(chosen);
                setFiles(null);
                setSummary(null);
                setError('');
              }}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="xlsx-delimiter">
              Separator
            </label>
            <select id="xlsx-delimiter" className="select" value={delimiter} onChange={(event) => setDelimiter(event.target.value as Delimiter)}>
              <option value="comma">Comma</option>
              <option value="semicolon">Semicolon</option>
              <option value="tab">Tab</option>
            </select>
          </div>
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || busy || !file} onClick={() => void run()}>
            {busy ? 'Reading…' : 'Convert to CSV'}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={busy || !file}
            onClick={() => {
              setFile(null);
              setFiles(null);
              setSummary(null);
              setError('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!file && 'No workbook yet. Choose an .xlsx file.'}
        {file && !summary && !error && `${file.name} ready.`}
        {error && 'The workbook was not converted. The reason is below.'}
        {summary && `${summary.sheets} sheet${summary.sheets === 1 ? '' : 's'} and ${summary.rows} rows read.`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {files && (
        <section className="card stack" aria-labelledby="xlsx-result-heading">
          <h2 id="xlsx-result-heading">Your CSV {files.length === 1 ? 'file' : 'files'}</h2>
          <ul>
            {files.map((entry) => (
              <li key={entry.name}>{entry.name}</li>
            ))}
          </ul>
          <p>
            <button type="button" className="btn btn--primary" onClick={download}>
              Download {files.length === 1 ? files[0]?.name : 'all sheets as ZIP'}
            </button>
          </p>
          <p className="muted">
            Cells come out as they are stored: formulas become their last saved value, dates stay as the serial number
            Excel keeps, and merged cells are not rebuilt.
          </p>
        </section>
      )}
    </div>
  );
}
