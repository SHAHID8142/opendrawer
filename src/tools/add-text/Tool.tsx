// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for add-text: type a line, choose pages, size and corner, download the stamped PDF.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { parseExplicitPages, parsePageSelection, togglePageInRange, validatePageRangeSyntax } from '../../lib/page-range';
import { countPdfPages } from '../../lib/pdf';
import { addTextToPdf, MAX_TEXT_LENGTH } from './engine';
import { TextOptionsFields } from './TextOptionsFields';
import { MAX_STAMP_MARGIN_MM, MAX_STAMP_SIZE_PT, MIN_STAMP_SIZE_PT, nonLatinSample, type TextPlacement } from '../../lib/text-stamp.ts';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [range, setRange] = useState('');
  const [text, setText] = useState('');
  const [sizePt, setSizePt] = useState('18');
  const [marginMm, setMarginMm] = useState('15');
  const [placement, setPlacement] = useState<TextPlacement>('bottom-right');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; placed: number; overflowPages: number } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const offenders = nonLatinSample(text);
  const parsedSize = Number(sizePt);
  const parsedMargin = Number(marginMm);
  const textError =
    text.trim().length === 0
      ? 'Type the text to place.'
      : text.length > MAX_TEXT_LENGTH
        ? `Keep it under ${MAX_TEXT_LENGTH} characters.`
        : offenders.length > 0
          ? `The built-in font covers Latin letters only; remove: ${offenders.join(' ')}`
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
  const boundsError =
    pageCount !== null && syntaxError === null && selection === null
      ? (() => {
          try {
            parsePageSelection(range, pageCount);
            return null;
          } catch (cause) {
            return cause instanceof Error ? cause.message : 'That range is outside the document.';
          }
        })()
      : null;
  const canRun =
    ready &&
    !busy &&
    file !== null &&
    pageCount !== null &&
    textError === null &&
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
      const result = await addTextToPdf(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        { text, placement, sizePt: Math.round(parsedSize), marginMm: parsedMargin, pages },
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, placed: result.placed, overflowPages: result.overflowPages });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The text could not be added.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-text.pdf`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="add-text-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to stamp text on"
        hint="It stays on this device. The text becomes part of the page content."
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
          <TextOptionsFields
            text={text}
            sizePt={sizePt}
            marginMm={marginMm}
            placement={placement}
            busy={busy}
            textError={textError}
            sizeError={sizeError}
            marginError={marginError}
            onTextChange={(value) => {
              setText(value);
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
              <label className="field__label" htmlFor="add-text-range">
                Pages to stamp
              </label>
              <input
                id="add-text-range"
                className="input"
                type="text"
                inputMode="numeric"
                placeholder="for example 2, 5-7"
                value={range}
                aria-invalid={syntaxError || boundsError ? 'true' : undefined}
                aria-describedby="add-text-range-help"
                onChange={(event) => {
                  setRange(event.target.value);
                  setOut(null);
                  setPhase('idle');
                }}
              />
              <p id="add-text-range-help" className="field__hint">
                {selection && selection.length > 0
                  ? `The text goes on ${selection.length} page${selection.length === 1 ? '' : 's'}.`
                  : `This document has ${pageCount} page${pageCount === 1 ? '' : 's'}. Type the pages, or click thumbnails above.`}
              </p>
              {(syntaxError || boundsError) && (
                <p className="field__error" role="alert">
                  {syntaxError ?? boundsError}
                </p>
              )}
            </div>
          </fieldset>

          <p>
            <button type="button" className="btn btn--primary" disabled={!canRun} onClick={() => void run()}>
              {busy ? 'Placing…' : 'Place the text'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && 'Writing the text…'}
        {phase === 'done' && out && `Text placed on ${out.placed} page${out.placed === 1 ? '' : 's'}.`}
        {phase === 'error' && 'The text was not placed. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="add-text-result-heading">
          <h2 id="add-text-result-heading">Your PDF with the text added</h2>
          {out.overflowPages > 0 && (
            <p className="note note--warning">
              The line was wider than the page allows on {out.overflowPages} page{out.overflowPages === 1 ? '' : 's'};
              it starts at the margin and may run off the edge. Use a smaller size or fewer words.
            </p>
          )}
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename={`${file?.name.replace(/\.pdf$/i, '') ?? 'document'}-text.pdf`} />
          <p className="muted">
            The text is part of the page now and cannot be removed by this app. Digital signatures
            stop being valid.
          </p>
        </section>
      )}
    </div>
  );
}
