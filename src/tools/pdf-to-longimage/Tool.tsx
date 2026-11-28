// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for pdf-to-longimage: stack every page into one tall, scrollable image.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { countPdfPages } from '../../lib/pdf';
import { MAX_WIDTH_PX, MIN_WIDTH_PX } from './plan.ts';
import { renderLongImage, type LongImageFormat } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [width, setWidth] = useState('800');
  const [format, setFormat] = useState<LongImageFormat>('png');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ blob: Blob; pages: number; width: number; height: number } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';
  const parsedWidth = Number(width);
  const widthError =
    !Number.isFinite(parsedWidth) || parsedWidth < MIN_WIDTH_PX || parsedWidth > MAX_WIDTH_PX
      ? `Width must be ${MIN_WIDTH_PX}–${MAX_WIDTH_PX} pixels.`
      : null;
  const canRun = ready && !busy && file !== null && pageCount !== null && widthError === null;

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
      const result = await renderLongImage(
        file,
        Math.round(parsedWidth),
        format,
        (done, total) => setProgress(`Page ${done} of ${total}…`),
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ blob: result.blob, pages: result.pages, width: result.width, height: result.height });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The tall image could not be built.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(out.blob, `${base}-long.${format === 'png' ? 'png' : 'jpg'}`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="longimage-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to stack"
        hint="It stays on this device. Up to 50 pages, 20,000 px tall, 80 megapixels."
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
          <fieldset className="fieldset" disabled={!ready || busy}>
            <legend>Image</legend>
            <p className="cluster">
              <span className="field">
                <label className="field__label" htmlFor="longimage-width">
                  Width (px)
                </label>
                <input
                  id="longimage-width"
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min={MIN_WIDTH_PX}
                  max={MAX_WIDTH_PX}
                  step="50"
                  value={width}
                  aria-invalid={widthError ? 'true' : undefined}
                  aria-describedby="longimage-width-help"
                  onChange={(event) => {
                    setWidth(event.target.value);
                    setOut(null);
                    setPhase('idle');
                  }}
                />
              </span>
              <span className="field">
                <label className="field__label" htmlFor="longimage-format">
                  Format
                </label>
                <select
                  id="longimage-format"
                  className="select"
                  value={format}
                  onChange={(event) => {
                    setFormat(event.target.value as LongImageFormat);
                    setOut(null);
                    setPhase('idle');
                  }}
                >
                  <option value="png">PNG (lossless, larger)</option>
                  <option value="jpeg">JPEG (smaller)</option>
                </select>
              </span>
            </p>
            <p id="longimage-width-help" className="field__hint">
              {widthError ??
                `Pages stack top to bottom at ${Math.round(parsedWidth)} px wide. Mixed page sizes scale on the widest page.`}
            </p>
            {widthError && <p className="field__error" role="alert">{widthError}</p>}
          </fieldset>

          <p>
            <button type="button" className="btn btn--primary" disabled={!canRun} onClick={() => void run()}>
              {busy ? progress || 'Stacking…' : 'Stack all pages'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && progress}
        {phase === 'done' && out && `Stacked ${out.pages} pages into ${out.width} × ${out.height} px.`}
        {phase === 'error' && 'The image was not built. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="longimage-result-heading">
          <h2 id="longimage-result-heading">Your tall image</h2>
          <p className="result-summary">
            <span>{out.width.toLocaleString('en-GB')} × {out.height.toLocaleString('en-GB')} px</span>
            <span>{out.pages} pages</span>
            <span>{formatBytes(out.blob.size)}</span>
          </p>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the image
            </button>
          </p>
          <p className="muted">
            A very tall image may not display in some apps; the download itself is complete.
          </p>
        </section>
      )}
    </div>
  );
}
