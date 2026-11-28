// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for insert-blank: pick where blanks go and how many, download the longer PDF.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { countPdfPages } from '../../lib/pdf';
import { MAX_INSERT_COUNT, insertBlankPages } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [afterPage, setAfterPage] = useState('1');
  const [count, setCount] = useState('1');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; inserted: number; newPageCount: number } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const parsedAfter = Number(afterPage);
  const parsedCount = Number(count);
  const positionError =
    pageCount !== null &&
    (!Number.isInteger(parsedAfter) || parsedAfter < 0 || parsedAfter > pageCount)
      ? `Choose a position between 0 and ${pageCount}. 0 puts blanks before the first page.`
      : null;
  const countError =
    !Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > MAX_INSERT_COUNT
      ? `Insert between 1 and ${MAX_INSERT_COUNT} blank pages.`
      : null;
  const canRun =
    ready && !busy && file !== null && pageCount !== null && positionError === null && countError === null;

  async function choose(chosen: File) {
    setFile(chosen);
    setOut(null);
    setPhase('idle');
    setError(null);
    setPageCount(null);
    const count = await countPdfPages(new Uint8Array(await chosen.arrayBuffer()));
    setPageCount(count);
    if (count === null) {
      setError('That file could not be read as a PDF. It may be damaged or password protected.');
      setPhase('error');
    }
  }

  async function run() {
    if (!file) return;
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const result = await insertBlankPages(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        { afterPage: parsedAfter, count: parsedCount },
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, inserted: result.inserted, newPageCount: result.newPageCount });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The blank pages could not be inserted.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-blanks.pdf`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="insert-blank-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to add blank pages to"
        hint="It stays on this device. Blanks match the size of the page they sit next to."
        buttonLabel="Choose a PDF"
        disabled={!ready}
        selectedFile={file ? { name: file.name, size: file.size, detail: pageCount === null ? undefined : `${pageCount} pages` } : null}
        onClear={() => {
          setFile(null);
          setPageCount(null);
          setOut(null);
          setPhase('idle');
          setError(null);
        }}
        onFiles={(chosen) => {
          const first = chosen[0];
          if (first) void choose(first);
        }}
      />

      {file && pageCount !== null && (
        <div className="card">
          <fieldset className="fieldset" disabled={!ready || busy}>
            <legend>Where and how many</legend>
            <p className="cluster">
              <span className="field">
                <label className="field__label" htmlFor="insert-blank-after">
                  Insert after page
                </label>
                <input
                  id="insert-blank-after"
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max={pageCount}
                  step="1"
                  value={afterPage}
                  aria-invalid={positionError ? 'true' : undefined}
                  aria-describedby="insert-blank-after-help"
                  onChange={(event) => {
                    setAfterPage(event.target.value);
                    setOut(null);
                    setPhase('idle');
                  }}
                />
              </span>
              <span className="field">
                <label className="field__label" htmlFor="insert-blank-count">
                  How many blanks
                </label>
                <input
                  id="insert-blank-count"
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max={MAX_INSERT_COUNT}
                  step="1"
                  value={count}
                  aria-invalid={countError ? 'true' : undefined}
                  onChange={(event) => {
                    setCount(event.target.value);
                    setOut(null);
                    setPhase('idle');
                  }}
                />
              </span>
            </p>
            <p id="insert-blank-after-help" className="field__hint">
              {positionError ??
                `0 puts blanks before the first page; ${pageCount} puts them at the end. Each blank copies the size of the page it sits next to.`}
            </p>
            {countError && (
              <p className="field__error" role="alert">
                {countError}
              </p>
            )}
          </fieldset>

          <p>
            <button type="button" className="btn btn--primary" disabled={!canRun} onClick={() => void run()}>
              {busy ? 'Inserting…' : 'Insert the blank pages'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && 'Inserting the blanks…'}
        {phase === 'done' && out && `Added ${out.inserted} blank page${out.inserted === 1 ? '' : 's'}. The file now has ${out.newPageCount}.`}
        {phase === 'error' && 'The blanks were not inserted. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="insert-blank-result-heading">
          <h2 id="insert-blank-result-heading">Your PDF with blanks</h2>
          <p className="result-summary">
            <span>{out.newPageCount} pages total</span>
            <span>{out.inserted} blank</span>
          </p>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename={`${file?.name.replace(/\.pdf$/i, '') ?? 'document'}-blanks.pdf`} />
          <p className="muted">Written in this tab. Nothing is stored after you close it.</p>
        </section>
      )}
    </div>
  );
}
