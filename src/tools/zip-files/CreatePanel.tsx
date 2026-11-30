// SPDX-License-Identifier: AGPL-3.0-or-later
// Create half of the zip tool: pick files, choose a compression level, download one archive.
import { useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { writeZip, type Compression } from '../../lib/zip-write';

export function CreatePanel() {
  const [files, setFiles] = useState<File[]>([]);
  const [level, setLevel] = useState<Compression>('deflate');
  const [name, setName] = useState('archive');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<{ entries: number; bytes: number; source: number } | null>(null);

  async function build() {
    if (files.length === 0) return;
    setBusy(true);
    setError('');
    setSummary(null);
    try {
      const entries = await Promise.all(
        files.map(async (file) => ({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), modified: file.lastModified })),
      );
      const archive = await writeZip(entries, level);
      const source = files.reduce((sum, file) => sum + file.size, 0);
      setSummary({ entries: files.length, bytes: archive.length, source });
      downloadBlob(bytesToBlob(archive, 'application/zip'), `${(name || 'archive').replace(/[^\w -]+/g, '').trim() || 'archive'}.zip`);
    } catch {
      setError('The archive could not be written. Try fewer or smaller files.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="zip-files-input">
            Files to put in the archive
          </label>
          <input
            id="zip-files-input"
            className="input"
            type="file"
            multiple
            onChange={(event) => {
              setFiles(Array.from(event.target.files ?? []));
              setSummary(null);
              setError('');
            }}
          />
          <p className="field__hint">
            {files.length === 0
              ? 'Choose as many files as you like; folders are not included.'
              : `${files.length} file${files.length === 1 ? '' : 's'}, ${formatBytes(files.reduce((sum, file) => sum + file.size, 0))} in total.`}
          </p>
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="zip-files-name">
              Archive name
            </label>
            <input id="zip-files-name" className="input" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="zip-files-level">
              Compression
            </label>
            <select id="zip-files-level" className="select" value={level} onChange={(event) => setLevel(event.target.value as Compression)}>
              <option value="deflate">Deflate (smaller)</option>
              <option value="store">Store (faster, same size)</option>
            </select>
          </div>
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={busy || files.length === 0} onClick={() => void build()}>
            {busy ? 'Packing…' : 'Make the .zip'}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={busy || files.length === 0}
            onClick={() => {
              setFiles([]);
              setSummary(null);
              setError('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {files.length === 0 && 'Nothing selected yet.'}
        {error && 'The archive was not written. The reason is below.'}
        {summary &&
          `${summary.entries} entries packed into ${formatBytes(summary.bytes)} from ${formatBytes(summary.source)}.`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
