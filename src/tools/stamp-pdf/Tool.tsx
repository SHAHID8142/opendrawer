// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for stamp-pdf: pick a preset word or type one, choose pages, download the stamped PDF.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { parseExplicitPages, parsePageSelection, togglePageInRange, validatePageRangeSyntax } from '../../lib/page-range';
import { countPdfPages } from '../../lib/pdf';
import { MAX_STAMP_MARGIN_MM, MAX_STAMP_SIZE_PT, MIN_STAMP_SIZE_PT, nonLatinSample, type TextPlacement } from '../../lib/text-stamp.ts';
import { StampWordFields } from './StampWordFields';
import { addStampToPdf, MAX_WORD_LENGTH } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [range, setRange] = useState('');
  const [word, setWord] = useState('DRAFT');
  const [sizePt, setSizePt] = useState('48');
  const [marginMm, setMarginMm] = useState('15');
  const [placement, setPlacement] = useState<TextPlacement>('centre');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; placed: number } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const offenders = nonLatinSample(word);
  const parsedSize = Number(sizePt);
  const parsedMargin = Number(marginMm);
  const wordError =
    word.trim().length === 0
      ? 'Pick a preset or type a word.'
      : word.length > MAX_WORD_LENGTH
        ? `Keep it under ${MAX_WORD_LENGTH} characters.`
        : offenders.length > 0
          ? `Latin letters only; remove: ${offenders.join(' ')}`
          : null;
  const sizeError =
    !Number.isFinite(parsedSize) || parsedSize < MIN_STAMP_SIZE_PT || parsedSize > MAX_STAMP_SIZE_PT
      ? `Size must be ${MIN_STAMP_SIZE_PT}–${MAX_STAMP_SIZE_PT} points.`
      : null;
  const marginError =
    !Number.isFinite(parsedMargin) || parsedMargin < 0 || parsedMargin > MAX_STAMP_MARGIN_MM
      ? `Margin must be 0–${MAX_STAMP_MARGIN_MM} mm.`
      : null;
  const syntaxError = validatePageRangeSyntax(range);
  const selection =
    pageCount !== null && syntaxError === null
      ? range.trim() === ''
        ? []
        : (() => {
            try {
              return parsePageSelection(range, pageCount);
            } catch {
              return null;
            }
          })()
      : null;
  const canRun =
    ready &&
    !busy &&
    file !== null &&
    pageCount !== null &&
    wordError === null &&
    sizeError === null &&
    marginError === null &&
    syntaxError === null &&
    selection !== null &&
    selection.length > 0;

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
    if (!file || pageCount === null) return;
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const pages = parsePageSelection(range, pageCount);
      const result = await addStampToPdf(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        { word, placement, sizePt: Math.round(parsedSize), marginMm: parsedMargin, pages },
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, placed: result.placed });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The word could not be stamped.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-stamped.pdf`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="stamp-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to stamp"
        hint="It stays on this device. The word becomes part of the page content."
        buttonLabel="Choose a PDF"
        disabled={!ready}
        selectedFile={file ? { name: file.name, size: file.size, detail: pageCount === null ? undefined : `${pageCount} pages` } : null}
        selectedPages={pageCount ? parseExplicitPages(range, pageCount) : []}
        onTogglePage={
          pageCount
            ? (pageNo) => {
                setRange((curr) => togglePageInRange(curr, pageNo, pageCount));
                setOut(null);
                setPhase('idle');
              }
            : undefined
        }
        onClear={() => {
          setFile(null);
          setPageCount(null);
          setRange('');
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
        <div className="card stack">
          <StampWordFields
            word={word}
            sizePt={sizePt}
            marginMm={marginMm}
            placement={placement}
            busy={busy}
            wordError={wordError}
            sizeError={sizeError}
            marginError={marginError}
            onWordChange={(value) => {
              setWord(value);
              setOut(null);
              setPhase('idle');
            }}
            onSizeChange={(value) => {
              setSizePt(value);
              setOut(null);
              setPhase('idle');
            }}
            onMarginChange={(value) => {
              setMarginMm(value);
              setOut(null);
              setPhase('idle');
            }}
            onPlacementChange={(value) => {
              setPlacement(value);
              setOut(null);
              setPhase('idle');
            }}
          />

          <fieldset className="fieldset" disabled={!ready || busy}>
            <legend>Pages</legend>
            <div className="field">
              <label className="field__label" htmlFor="stamp-range">
                Pages to stamp
              </label>
              <input
                id="stamp-range"
                className="input"
                type="text"
                inputMode="numeric"
                placeholder="for example 1-3"
                value={range}
                aria-invalid={syntaxError || !selection ? 'true' : undefined}
                aria-describedby="stamp-range-help"
                onChange={(event) => {
                  setRange(event.target.value);
                  setOut(null);
                  setPhase('idle');
                }}
              />
              <p id="stamp-range-help" className="field__hint">
                {selection && selection.length > 0
                  ? `The word goes on ${selection.length} page${selection.length === 1 ? '' : 's'}.`
                  : `This document has ${pageCount} page${pageCount === 1 ? '' : 's'}. Type the pages, or click thumbnails above.`}
              </p>
              {syntaxError && (
                <p className="field__error" role="alert">
                  {syntaxError}
                </p>
              )}
            </div>
          </fieldset>

          <p>
            <button type="button" className="btn btn--primary" disabled={!canRun} onClick={() => void run()}>
              {busy ? 'Stamping…' : 'Stamp the word'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && 'Stamping…'}
        {phase === 'done' && out && `Stamped on ${out.placed} page${out.placed === 1 ? '' : 's'}.`}
        {phase === 'error' && 'The word was not stamped. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="stamp-result-heading">
          <h2 id="stamp-result-heading">Your stamped PDF</h2>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename={`${file?.name.replace(/\.pdf$/i, '') ?? 'document'}-stamped.pdf`} />
          <p className="muted">The word is part of the page and cannot be removed by this app.</p>
        </section>
      )}
    </div>
  );
}
