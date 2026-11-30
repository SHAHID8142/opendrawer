// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for the code reader: a picture in, the payload out. Nothing is opened or followed.
import { useEffect, useState } from 'react';
import { describePayload } from './decode';
import { readCodeFromFile } from './read-image';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [found, setFound] = useState<{ text: string; format: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function run(chosen: File) {
    setBusy(true);
    setError('');
    setFound(null);
    setNotice('');
    try {
      const result = await readCodeFromFile(chosen);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setFound({ text: result.found.text, format: result.found.format });
    } catch {
      setError('The image could not be read. Reload the page and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!found) return;
    try {
      await navigator.clipboard.writeText(found.text);
      setNotice('Copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; select the text and copy it.');
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="code-reader-file">
            Choose a picture of a QR code or barcode
          </label>
          <input
            id="code-reader-file"
            className="input"
            type="file"
            accept="image/*,.svg,.ico,.tif,.tiff"
            disabled={!ready || busy}
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              setFile(chosen);
              setError('');
              setFound(null);
              setNotice('');
              if (chosen) void run(chosen);
            }}
          />
          <p className="field__hint">
            A screenshot works best. Photos are read too, but they need to be straight and in focus.
          </p>
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || busy || !file} onClick={() => file && void run(file)}>
            {busy ? 'Reading…' : 'Read the code again'}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={busy || (!file && !found)}
            onClick={() => {
              setFile(null);
              setFound(null);
              setError('');
              setNotice('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!file && 'No picture yet. Choose a screenshot of the code.'}
        {busy && 'Looking for a code in that picture.'}
        {error && 'Nothing was read. The reason is below.'}
        {found && `${found.format} read. It looks like a ${describePayload(found.text).toLowerCase()}.`}
        {notice && ` ${notice}`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {found && (
        <section className="card stack" aria-labelledby="code-reader-result">
          <h2 id="code-reader-result">What the code says</h2>
          <div className="field">
            <label className="field__label" htmlFor="code-reader-text">
              {found.format} · {describePayload(found.text)}
            </label>
            <textarea id="code-reader-text" className="textarea textarea--mono" rows={6} value={found.text} readOnly />
          </div>
          <p className="cluster">
            <button type="button" className="btn btn--primary" onClick={() => void copy()}>
              Copy the text
            </button>
          </p>
          <p className="muted">
            The contents are shown as text and nothing else. Links are not opened, Wi-Fi details are not joined, and a
            contact card is not imported.
          </p>
        </section>
      )}
    </div>
  );
}
