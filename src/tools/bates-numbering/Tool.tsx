// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for bates-numbering: prefix, start, padding, corner and size — every page gets its label.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { countPdfPages } from '../../lib/pdf';
import { nonLatinSample, type TextPlacement } from '../../lib/text-stamp.ts';
import { addBatesNumbers, MAX_BATES_PREFIX, MAX_BATES_SIZE_PT, MIN_BATES_SIZE_PT } from './engine';
import { BatesFields } from './BatesFields';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [start, setStart] = useState('1');
  const [digits, setDigits] = useState('6');
  const [sizePt, setSizePt] = useState('10');
  const [placement, setPlacement] = useState<TextPlacement>('bottom-right');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; first: string; last: string } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const parsedStart = Number(start);
  const parsedDigits = Number(digits);
  const parsedSize = Number(sizePt);
  const prefixError =
    prefix.length > MAX_BATES_PREFIX
      ? `Keep the prefix under ${MAX_BATES_PREFIX} characters.`
      : nonLatinSample(prefix).length > 0
        ? 'The prefix covers Latin letters only.'
        : null;
  const suffixError =
    suffix.length > MAX_BATES_PREFIX
      ? `Keep the suffix under ${MAX_BATES_PREFIX} characters.`
      : nonLatinSample(suffix).length > 0
        ? 'The suffix covers Latin letters only.'
        : null;
  const startError =
    !Number.isInteger(parsedStart) || parsedStart < 1 ? 'Start at 1 or above.' : null;
  const digitsError =
    !Number.isInteger(parsedDigits) || parsedDigits < 1 || parsedDigits > 9
      ? 'Pad to 1–9 digits.'
      : null;
  const sizeError =
    !Number.isFinite(parsedSize) || parsedSize < MIN_BATES_SIZE_PT || parsedSize > MAX_BATES_SIZE_PT
      ? `Size must be ${MIN_BATES_SIZE_PT}–${MAX_BATES_SIZE_PT} points.`
      : null;
  const canRun =
    ready && !busy && file !== null && pageCount !== null &&
    prefixError === null && suffixError === null && startError === null &&
    digitsError === null && sizeError === null;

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
      const result = await addBatesNumbers(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        {
          prefix,
          suffix,
          start: parsedStart,
          digits: parsedDigits,
          placement,
          sizePt: Math.round(parsedSize),
          marginMm: 12.7,
        },
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, first: result.firstLabel, last: result.lastLabel });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The numbers could not be added.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-numbered.pdf`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="bates-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to number"
        hint="It stays on this device. Every page gets its own sequential label."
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
        <div className="card stack">
          <BatesFields
            pageCount={pageCount}
            prefix={prefix}
            suffix={suffix}
            start={start}
            digits={digits}
            sizePt={sizePt}
            placement={placement}
            busy={busy}
            prefixError={prefixError}
            suffixError={suffixError}
            startError={startError}
            digitsError={digitsError}
            sizeError={sizeError}
            onPrefixChange={(value) => {
              setPrefix(value);
              setOut(null);
              setPhase('idle');
            }}
            onSuffixChange={(value) => {
              setSuffix(value);
              setOut(null);
              setPhase('idle');
            }}
            onStartChange={(value) => {
              setStart(value);
              setOut(null);
              setPhase('idle');
            }}
            onDigitsChange={(value) => {
              setDigits(value);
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

          <p>
            <button type="button" className="btn btn--primary" disabled={!canRun} onClick={() => void run()}>
              {busy ? 'Numbering…' : 'Number every page'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && 'Numbering the pages…'}
        {phase === 'done' && out && `Labelled ${pageCount ?? 0} pages: ${out.first} through ${out.last}.`}
        {phase === 'error' && 'The numbers were not added. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="bates-result-heading">
          <h2 id="bates-result-heading">Your numbered PDF</h2>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename={`${file?.name.replace(/\.pdf$/i, '') ?? 'document'}-numbered.pdf`} />
          <p className="muted">The labels are part of the pages and cannot be removed by this app.</p>
        </section>
      )}
    </div>
  );
}
