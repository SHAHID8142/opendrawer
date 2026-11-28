// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for create-pdf: pick a size and page count, optionally title page one, download.
import { useEffect, useState } from 'react';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { MAX_PAGES, MIN_PAGES, createPdfDocument, PAGE_SIZES } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';
type SizeKey = keyof typeof PAGE_SIZES;

export default function Tool() {
  const [pageCount, setPageCount] = useState('1');
  const [size, setSize] = useState<SizeKey>('a4');
  const [title, setTitle] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; pages: number; sizeLabel: string } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const parsedCount = Number(pageCount);
  const countError =
    !Number.isInteger(parsedCount) || parsedCount < MIN_PAGES || parsedCount > MAX_PAGES
      ? `Create between ${MIN_PAGES} and ${MAX_PAGES} pages.`
      : null;
  const titleError = title.length > 80 ? 'Keep the title under 80 characters.' : null;
  const canRun = ready && !busy && countError === null && titleError === null;

  async function run() {
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const result = await createPdfDocument({ name: 'new.pdf' }, {
        pageCount: parsedCount,
        size,
        title,
      });
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, pages: result.pages, sizeLabel: result.sizeLabel });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The document could not be created.');
      setPhase('error');
    }
  }

  function save() {
    if (!out) return;
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), 'new-document.pdf');
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <fieldset className="fieldset" disabled={!ready || busy}>
          <legend>Document</legend>
          <p className="cluster">
            <span className="field">
              <label className="field__label" htmlFor="create-count">
                Pages
              </label>
              <input
                id="create-count"
                className="input"
                type="number"
                inputMode="numeric"
                min={MIN_PAGES}
                max={MAX_PAGES}
                value={pageCount}
                aria-invalid={countError ? 'true' : undefined}
                onChange={(event) => {
                  setPageCount(event.target.value);
                  setOut(null);
                  setPhase('idle');
                }}
              />
            </span>
            <span className="field">
              <label className="field__label" htmlFor="create-size">
                Page size
              </label>
              <select
                id="create-size"
                className="select"
                value={size}
                onChange={(event) => {
                  setSize(event.target.value as SizeKey);
                  setOut(null);
                  setPhase('idle');
                }}
              >
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">US Letter (8.5 × 11 in)</option>
              </select>
            </span>
          </p>
          <div className="field">
            <label className="field__label" htmlFor="create-title">
              Title on the first page
            </label>
            <input
              id="create-title"
              className="input"
              type="text"
              placeholder="(optional)"
              value={title}
              aria-invalid={titleError ? 'true' : undefined}
              aria-describedby="create-title-help"
              onChange={(event) => {
                setTitle(event.target.value);
                setOut(null);
                setPhase('idle');
              }}
            />
            <p id="create-title-help" className="field__hint">
              {titleError ?? 'Optional, Latin letters only, drawn near the top of page one.'}
            </p>
          </div>
        </fieldset>

        <p>
          <button type="button" className="btn btn--primary" disabled={!canRun} onClick={() => void run()}>
            {busy ? 'Creating…' : 'Create the PDF'}
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && 'Choose a page count and size to begin.'}
        {phase === 'working' && 'Creating the document…'}
        {phase === 'done' && out && `Created ${out.pages} page${out.pages === 1 ? '' : 's'} in ${out.sizeLabel}.`}
        {phase === 'error' && 'The document was not created. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="create-result-heading">
          <h2 id="create-result-heading">Your new PDF</h2>
          <p className="result-summary">
            <span>{out.pages} page{out.pages === 1 ? '' : 's'}</span>
            <span>{out.sizeLabel}</span>
          </p>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename="new-document.pdf" />
          <p className="muted">Written in this tab. Nothing is stored after you close it.</p>
        </section>
      )}
    </div>
  );
}
