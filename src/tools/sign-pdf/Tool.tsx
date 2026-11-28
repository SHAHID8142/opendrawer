// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for sign-pdf: place a signature image or a typed name, then download the signed PDF.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { SignResultCard } from './SignResultCard';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { parseExplicitPages, parsePageSelection, togglePageInRange, validatePageRangeSyntax } from '../../lib/page-range';
import { countPdfPages } from '../../lib/pdf';
import { MAX_STAMP_MARGIN_MM, MAX_STAMP_SIZE_PT, MIN_STAMP_SIZE_PT, type TextPlacement } from '../../lib/text-stamp.ts';
import { SignOptionsFields } from './SignOptionsFields';
import { MAX_IMAGE_WIDTH_MM, MAX_NAME_LENGTH, MIN_IMAGE_WIDTH_MM, placeSignatureImage, typeSignatureName } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [mode, setMode] = useState<'image' | 'name'>('image');
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [pages, setPages] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [typedName, setTypedName] = useState('');
  const [placement, setPlacement] = useState<TextPlacement>('bottom-right');
  const [widthMm, setWidthMm] = useState('45');
  const [sizePt, setSizePt] = useState('24');
  const [marginMm, setMarginMm] = useState('15');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<Uint8Array | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const rangeError = validatePageRangeSyntax(pages);
  const parsedWidth = Number(widthMm);
  const parsedSize = Number(sizePt);
  const parsedMargin = Number(marginMm);
  const widthError =
    !Number.isFinite(parsedWidth) || parsedWidth < MIN_IMAGE_WIDTH_MM || parsedWidth > MAX_IMAGE_WIDTH_MM
      ? `Width must be ${MIN_IMAGE_WIDTH_MM}–${MAX_IMAGE_WIDTH_MM} mm.`
      : null;
  const sizeError =
    !Number.isFinite(parsedSize) || parsedSize < MIN_STAMP_SIZE_PT || parsedSize > MAX_STAMP_SIZE_PT
      ? `Size must be ${MIN_STAMP_SIZE_PT}–${MAX_STAMP_SIZE_PT} points.`
      : null;
  const marginError =
    !Number.isFinite(parsedMargin) || parsedMargin < 0 || parsedMargin > MAX_STAMP_MARGIN_MM
      ? `Margin must be 0–${MAX_STAMP_MARGIN_MM} mm.`
      : null;
  const nameError =
    mode === 'name' && typedName.trim().length === 0
      ? 'Type the name to place.'
      : mode === 'name' && typedName.length > MAX_NAME_LENGTH
        ? `Keep the name under ${MAX_NAME_LENGTH} characters.`
        : null;
  const boundsError =
    pageCount !== null && rangeError === null
      ? (() => {
          try {
            parsePageSelection(pages, pageCount);
            return null;
          } catch (cause) {
            return cause instanceof Error ? cause.message : 'That range is outside the document.';
          }
        })()
      : null;
  const canRun =
    ready && !busy && file !== null && pageCount !== null && rangeError === null && boundsError === null &&
    widthError === null && sizeError === null && marginError === null && nameError === null &&
    (mode === 'name' || image !== null);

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
      const bytes = new Uint8Array(await file.arrayBuffer());
      const input = { name: file.name, bytes };
      const result =
        mode === 'image' && image
          ? await placeSignatureImage(input, {
              image: { name: image.name, bytes: new Uint8Array(await image.arrayBuffer()) },
              placement,
              widthMm: parsedWidth,
              marginMm: parsedMargin,
              pages: parsePageSelection(pages, pageCount),
            })
          : await typeSignatureName(input, {
              typedName,
              placement,
              sizePt: Math.round(parsedSize),
              marginMm: parsedMargin,
              pages: parsePageSelection(pages, pageCount),
            });
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut(result.bytes);
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The signature could not be placed.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out, 'application/pdf'), `${base}-signed.pdf`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="sign-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to sign"
        hint="It stays on this device. A placed signature is a picture or text, not a certified signature."
        buttonLabel="Choose a PDF"
        disabled={!ready}
        selectedFile={file ? { name: file.name, size: file.size, detail: pageCount === null ? undefined : `${pageCount} pages` } : null}
        selectedPages={pageCount ? parseExplicitPages(pages, pageCount) : []}
        onTogglePage={
          pageCount
            ? (pageNo) => {
                setPages((curr) => togglePageInRange(curr, pageNo, pageCount));
                setOut(null);
                setPhase('idle');
              }
            : undefined
        }
        onClear={() => {
          setFile(null);
          setPageCount(null);
          setPages('');
          setImage(null);
          setTypedName('');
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
          <div className="cluster" role="group" aria-label="Signature kind">
            <button type="button" className="btn btn--secondary" aria-pressed={mode === 'image'} disabled={busy} onClick={() => { setMode('image'); setOut(null); setPhase('idle'); }}>
              Signature image
            </button>
            <button type="button" className="btn btn--secondary" aria-pressed={mode === 'name'} disabled={busy} onClick={() => { setMode('name'); setOut(null); setPhase('idle'); }}>
              Typed name
            </button>
          </div>

          {mode === 'image' ? (
            <FileDrop
              id="sign-image-input"
              accept="image/png,image/jpeg"
              multiple
              label="Choose the signature image"
              hint="Sign white paper, photograph or scan it, and export it as PNG or JPEG."
              buttonLabel="Choose an image"
              disabled={!ready || busy}
              previewFiles={image ? [image] : []}
              onFiles={(chosen) => {
                const first = chosen[0];
                if (first) setImage(first);
                setOut(null);
                setPhase('idle');
              }}
              onClear={() => {
                setImage(null);
                setOut(null);
                setPhase('idle');
              }}
            />
          ) : (
            <div className="field">
              <label className="field__label" htmlFor="sign-name">
                Name to place
              </label>
              <input
                id="sign-name"
                className="input"
                type="text"
                value={typedName}
                maxLength={MAX_NAME_LENGTH}
                aria-invalid={nameError ? 'true' : undefined}
                aria-describedby="sign-name-help"
                onChange={(event) => {
                  setTypedName(event.target.value);
                  setOut(null);
                  setPhase('idle');
                }}
              />
              <p id="sign-name-help" className="field__hint">
                {nameError ?? 'Latin letters only. A typed name is a label, not a signature act.'}
              </p>
            </div>
          )}

          <SignOptionsFields
            mode={mode}
            pages={pages}
            placement={placement}
            widthMm={widthMm}
            sizePt={sizePt}
            marginMm={marginMm}
            busy={busy}
            rangeError={rangeError ?? boundsError}
            widthError={widthError}
            sizeError={sizeError}
            marginError={marginError}
            onPagesChange={(value) => {
              setPages(value);
              setOut(null);
              setPhase('idle');
            }}
            onPlacementChange={(value) => {
              setPlacement(value);
              setOut(null);
              setPhase('idle');
            }}
            onWidthChange={(value) => {
              setWidthMm(value);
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
          />

          <p>
            <button type="button" className="btn btn--primary" disabled={!canRun} onClick={() => void run()}>
              {busy ? 'Placing…' : 'Place the signature'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && 'Placing the signature…'}
        {phase === 'done' && 'Signature placed.'}
        {phase === 'error' && 'The signature was not placed. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <SignResultCard
          bytes={out}
          fileBase={file?.name.replace(/\.pdf$/i, '') ?? 'document'}
          onSave={save}
        />
      )}
    </div>
  );
}
