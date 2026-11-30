// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for image-metadata: show what a photo carries, then download a copy with that removed.
import { useEffect, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { readMetadata, stripMetadata, type MetadataReport } from './metadata';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<MetadataReport | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [keepIcc, setKeepIcc] = useState(true);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function load(chosen: File) {
    setError('');
    setReport(null);
    setBytes(null);
    const loaded = new Uint8Array(await chosen.arrayBuffer());
    const found = readMetadata(loaded);
    if (!found) {
      setError('That file is not a JPEG or PNG. Other formats keep their metadata somewhere this reader cannot see.');
      return;
    }
    setBytes(loaded);
    setReport(found);
  }

  function save() {
    if (!bytes || !file) return;
    const result = stripMetadata(bytes, { keepIcc });
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const extension = report?.kind === 'png' ? 'png' : 'jpg';
    const base = file.name.replace(/\.[a-z0-9]+$/i, '') || 'image';
    downloadBlob(bytesToBlob(result.bytes, report?.kind === 'png' ? 'image/png' : 'image/jpeg'), `${base}-clean.${extension}`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="metadata-file">
            Choose a JPEG or PNG
          </label>
          <input
            id="metadata-file"
            className="input"
            type="file"
            accept="image/jpeg,image/png,.jpg,.jpeg,.png"
            disabled={!ready}
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              setFile(chosen);
              if (chosen) void load(chosen);
              else {
                setReport(null);
                setBytes(null);
                setError('');
              }
            }}
          />
        </div>

        <div className="field">
          <label className="field__label" htmlFor="metadata-icc">
            <input
              id="metadata-icc"
              type="checkbox"
              checked={keepIcc}
              onChange={(event) => setKeepIcc(event.target.checked)}
            />{' '}
            Keep the colour profile (ICC)
          </label>
          <p className="field__hint">
            The colour profile is not personal information, but removing it can shift colours slightly. Leave it on unless
            you need the smallest file.
          </p>
        </div>

        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!bytes} onClick={save}>
            Download without the metadata
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={!file && !report}
            onClick={() => {
              setFile(null);
              setReport(null);
              setBytes(null);
              setError('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!file && 'No picture yet. Choose a photo to see what it carries.'}
        {file && !report && !error && `Reading ${file.name}.`}
        {report && report.tags.length === 0 && report.removable.length === 0 && 'No metadata found in this file.'}
        {report && report.tags.length > 0 && `${report.tags.length} metadata entries found.`}
        {report && report.tags.length === 0 && report.removable.length > 0 && `${report.removable.length} metadata blocks found, with no readable tags.`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {report && report.hasLocation && (
        <div className="note note--warning">
          <h2>This photo carries a location</h2>
          <p>
            The GPS tags below can point at the place it was taken with street-level precision. Download the clean copy
            before you publish it.
          </p>
        </div>
      )}

      {report && report.tags.length > 0 && (
        <section className="card stack" aria-labelledby="metadata-tags">
          <h2 id="metadata-tags">What this file carries</h2>
          <div className="table-scroll">
            <table>
              <caption className="muted">Metadata entries found in the picture</caption>
              <thead>
                <tr>
                  <th scope="col">Field</th>
                  <th scope="col">Value</th>
                </tr>
              </thead>
              <tbody>
                {report.tags.map((tag) => (
                  <tr key={`${tag.label}-${tag.value}`}>
                    <th scope="row">{tag.label}</th>
                    <td>{tag.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {report && (
        <section className="card stack" aria-labelledby="metadata-blocks">
          <h2 id="metadata-blocks">Blocks that would be removed</h2>
          {report.removable.length === 0 ? (
            <p>Nothing to remove: this file is already clean.</p>
          ) : (
            <ul>
              {report.removable.map((block) => (
                <li key={block}>{block}</li>
              ))}
            </ul>
          )}
          {bytes && (
            <p className="muted">
              Removing a block deletes the whole segment and copies the rest of the file byte for byte, so the pixels are
              untouched: nothing is re-encoded and no quality is lost{file ? ` (${formatBytes(bytes.length)} in)` : ''}.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
