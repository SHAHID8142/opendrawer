// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for text-to-docx: text or a Markdown outline becomes a real Word document.
import { useEffect, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { textToDocx } from './engine';

export default function Tool() {
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [out, setOut] = useState<{ bytes: Uint8Array; paragraphs: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function run() {
    setBusy(true);
    setError('');
    setOut(null);
    try {
      const result = await textToDocx(text, { title });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOut({ bytes: result.bytes, paragraphs: result.paragraphs });
    } catch {
      setError('The document could not be written. Try a shorter text.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="text-docx-title">
            Document title (optional)
          </label>
          <input id="text-docx-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="text-docx-source">
            Your text — blank lines start a paragraph, # makes a heading
          </label>
          <textarea
            id="text-docx-source"
            className="textarea textarea--mono"
            rows={12}
            value={text}
            disabled={!ready}
            placeholder={'# Title\n\nA paragraph of body text.\n\n## Section\n- a bullet\n- another bullet'}
            onChange={(event) => {
              setText(event.target.value);
              setOut(null);
            }}
          />
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || busy || text.trim() === ''} onClick={() => void run()}>
            {busy ? 'Writing…' : 'Make the .docx'}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={text === ''}
            onClick={() => {
              setText('');
              setOut(null);
              setError('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {text.trim() === '' && 'No text yet. Paste something to turn into a document.'}
        {error && 'The document was not written. The reason is below.'}
        {out && `${out.paragraphs} paragraphs written.`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="text-docx-result">
          <h2 id="text-docx-result">Your Word document</h2>
          <p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() =>
                downloadBlob(
                  bytesToBlob(out.bytes, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
                  `${(title || 'document').replace(/[^\w -]+/g, '').trim() || 'document'}.docx`,
                )
              }
            >
              Download .docx
            </button>
          </p>
          <p className="muted">
            Headings, paragraphs and bullet lines are written with Word&apos;s defaults. There are no tables, images,
            columns, headers or custom fonts — edit the result in Word if you need them.
          </p>
        </section>
      )}
    </div>
  );
}
