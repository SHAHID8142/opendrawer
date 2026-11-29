// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for text-to-pptx: an outline in, a deck out. The generator is downloaded on demand.
import { useEffect, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { textToPptx } from './engine';

export default function Tool() {
  const [text, setText] = useState('');
  const [title, setTitle] = useState('Slides');
  const [wide, setWide] = useState(true);
  const [out, setOut] = useState<{ bytes: Uint8Array; slides: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function run() {
    setBusy(true);
    setError('');
    setOut(null);
    try {
      const result = await textToPptx(text, { title, wide });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOut({ bytes: result.bytes, slides: result.slides });
    } catch {
      setError('The presentation could not be written. Try a shorter outline.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="pptx-title">
              Deck title (file name and document title)
            </label>
            <input id="pptx-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="pptx-shape">
              Slide size
            </label>
            <select id="pptx-shape" className="select" value={wide ? 'wide' : 'standard'} onChange={(event) => setWide(event.target.value === 'wide')}>
              <option value="wide">16:9 widescreen</option>
              <option value="standard">4:3 standard</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="pptx-source">
            Outline — one # heading per slide, dashes for bullets
          </label>
          <textarea
            id="pptx-source"
            className="textarea textarea--mono"
            rows={12}
            value={text}
            disabled={!ready}
            placeholder={'# Launch plan\n- Ship the beta\n- Tell the customers\n\n# Risks\n- Hiring is slow'}
            onChange={(event) => {
              setText(event.target.value);
              setOut(null);
            }}
          />
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || busy || text.trim() === ''} onClick={() => void run()}>
            {busy ? 'Building the deck…' : 'Make the .pptx'}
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
        {text.trim() === '' && 'No outline yet. A heading per slide is enough to start.'}
        {busy && 'The slide generator is downloaded once, then the deck is written in this tab.'}
        {error && 'The deck was not written. The reason is below.'}
        {out && `${out.slides} slide${out.slides === 1 ? '' : 's'} written.`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="text-pptx-result">
          <h2 id="text-pptx-result">Your presentation</h2>
          <p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() =>
                downloadBlob(
                  bytesToBlob(out.bytes, 'application/vnd.openxmlformats-officedocument.presentationml.presentation'),
                  `${(title || 'slides').replace(/[^\w -]+/g, '').trim() || 'slides'}.pptx`,
                )
              }
            >
              Download .pptx
            </button>
          </p>
          <p className="muted">
            Plain slides: a title and bullet lines, in the default template. There are no images, charts, speaker notes,
            transitions or themes — open it in PowerPoint, Keynote or Slides to add them.
          </p>
        </section>
      )}
    </div>
  );
}
