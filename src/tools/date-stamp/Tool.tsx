// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for date-stamp: pick a date and style, choose pages, download the stamped PDF.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { parseExplicitPages, parsePageSelection, togglePageInRange, validatePageRangeSyntax } from '../../lib/page-range';
import { countPdfPages } from '../../lib/pdf';
import { MAX_STAMP_MARGIN_MM, MAX_STAMP_SIZE_PT, MIN_STAMP_SIZE_PT, type TextPlacement } from '../../lib/text-stamp.ts';
import { DateOptionsFields } from './DateOptionsFields';
import { addDateStamp, formatDate, type DateStyle } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

function todayIso(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${mm}-${dd}`;
}

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [range, setRange] = useState('');
  const [date, setDate] = useState(todayIso);
  const [style, setStyle] = useState<DateStyle>('iso');
  const [sizePt, setSizePt] = useState('12');
  const [placement, setPlacement] = useState<TextPlacement>('top-right');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; placed: number; label: string } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const parsedSize = Number(sizePt);
  const sizeError =
    !Number.isFinite(parsedSize) || parsedSize < MIN_STAMP_SIZE_PT || parsedSize > MAX_STAMP_SIZE_PT
      ? `Size must be ${MIN_STAMP_SIZE_PT}–${MAX_STAMP_SIZE_PT} points.`
      : null;
  const dateError = formatDate(date, style) === null ? 'Pick a real calendar date.' : null;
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
    dateError === null &&
    sizeError === null &&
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
      const result = await addDateStamp(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        { date, style, placement, sizePt: Math.round(parsedSize), marginMm: 10, pages },
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, placed: result.placed, label: result.label });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The date could not be stamped.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-dated.pdf`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="date-stamp-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to date-stamp"
        hint="It stays on this device. The date is a printed label from your device's calendar, not a trusted timestamp."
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
          <DateOptionsFields
            date={date}
            style={style}
            sizePt={sizePt}
            placement={placement}
            busy={busy}
            dateError={dateError}
            sizeError={sizeError}
            onDateChange={(value) => {
              setDate(value);
              setOut(null);
              setPhase('idle');
            }}
            onStyleChange={(value) => {
              setStyle(value);
              setOut(null);
              setPhase('idle');
            }}
            onSizeChange={(value) => {
              setSizePt(value);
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
              <label className="field__label" htmlFor="date-stamp-range">
                Pages to stamp
              </label>
              <input
                id="date-stamp-range"
                className="input"
                type="text"
                inputMode="numeric"
                placeholder="for example 1-3"
                value={range}
                aria-invalid={syntaxError || boundsError ? 'true' : undefined}
                aria-describedby="date-stamp-range-help"
                onChange={(event) => {
                  setRange(event.target.value);
                  setOut(null);
                  setPhase('idle');
                }}
              />
              <p id="date-stamp-range-help" className="field__hint">
                {selection && selection.length > 0
                  ? `The date goes on ${selection.length} page${selection.length === 1 ? '' : 's'}.`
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
              {busy ? 'Stamping…' : 'Stamp the date'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && 'Stamping the date…'}
        {phase === 'done' && out && `Stamped ${out.label} on ${out.placed} page${out.placed === 1 ? '' : 's'}.`}
        {phase === 'error' && 'The date was not stamped. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="date-stamp-result-heading">
          <h2 id="date-stamp-result-heading">Your dated PDF</h2>
          <p>
            The label reads <strong>{out.label}</strong>. It comes from this device's calendar, so
            it is not proof of when the file was signed or sent.
          </p>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename={`${file?.name.replace(/\.pdf$/i, '') ?? 'document'}-dated.pdf`} />
          <p className="muted">The stamp is part of the page and cannot be removed by this app.</p>
        </section>
      )}
    </div>
  );
}
