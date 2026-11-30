// SPDX-License-Identifier: AGPL-3.0-or-later
// Extract half of the zip tool: read the directory, show what is inside, save files one by one.
import { useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { extractEntry, inspectZip, type ArchiveItem } from './archive';

interface Loaded {
  bytes: Uint8Array;
  items: ArchiveItem[];
  totalBytes: number;
}

export function ExtractPanel() {
  const [archive, setArchive] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load(file: File) {
    setBusy(true);
    setError('');
    setNotice('');
    setArchive(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const inspected = inspectZip(bytes);
      if (!inspected.ok) {
        setError(inspected.message);
        return;
      }
      setArchive({ bytes, items: inspected.items, totalBytes: inspected.totalBytes });
    } finally {
      setBusy(false);
    }
  }

  async function save(item: ArchiveItem) {
    if (!archive) return;
    const extracted = await extractEntry(archive.bytes, item);
    if (!extracted.ok) {
      setError(extracted.message);
      return;
    }
    setError('');
    setNotice(`Saved ${item.name}.`);
    downloadBlob(bytesToBlob(extracted.bytes, 'application/octet-stream'), item.name);
  }

  return (
    <div className="stack">
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="zip-open-input">
            Open an archive
          </label>
          <input
            id="zip-open-input"
            className="input"
            type="file"
            accept=".zip,application/zip"
            disabled={busy}
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              if (chosen) void load(chosen);
              else {
                setArchive(null);
                setError('');
                setNotice('');
              }
            }}
          />
          <p className="field__hint">
            The directory is read first: names and sizes are listed before anything is unpacked.
          </p>
        </div>
        <p className="cluster">
          <button
            type="button"
            className="btn btn--secondary"
            disabled={busy || !archive}
            onClick={() => {
              setArchive(null);
              setError('');
              setNotice('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!archive && !error && 'No archive open yet.'}
        {busy && 'Reading the archive directory…'}
        {error && 'The archive was not opened. The reason is below.'}
        {archive && `${archive.items.length} file${archive.items.length === 1 ? '' : 's'}, ${formatBytes(archive.totalBytes)} unpacked.`}
        {notice && ` ${notice}`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {archive && (
        <section className="card stack" aria-labelledby="zip-open-list">
          <h2 id="zip-open-list">What is inside</h2>
          <ul className="stack" role="list">
            {archive.items.map((item) => (
              <li key={`${item.index}-${item.rawName}`} className="cluster">
                <span>
                  <strong>{item.name}</strong>
                  {item.name !== item.rawName && <span className="muted"> (stored as {item.rawName})</span>}
                  <br />
                  <span className="muted">{formatBytes(item.size)}</span>
                </span>
                <button type="button" className="btn btn--secondary" onClick={() => void save(item)}>
                  Save this file
                </button>
              </li>
            ))}
          </ul>
          <p className="muted">
            Files are unpacked one at a time, and each one is checked against the checksum in the archive. Folders inside
            the archive are flattened: the file keeps its own name, never a path.
          </p>
        </section>
      )}
    </div>
  );
}
