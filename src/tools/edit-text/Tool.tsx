// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for edit-text: click a text line on the rendered page, retype it, download.
// The overlay mirrors PDF.js text-layer maths: region points mapped onto the canvas box.
import { useEffect, useRef, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { countPdfPages } from '../../lib/pdf';
import { readPdfTextRegions, type PdfRegionPage } from '../../lib/pdf-text';
import { editPdfLine, MAX_REPLACEMENT_LENGTH } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [pages, setPages] = useState<PdfRegionPage[]>([]);
  const [pageNumber, setPageNumber] = useState(1);
  const [selected, setSelected] = useState<{ regionIndex: number; original: string } | null>(null);
  const [replacement, setReplacement] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; fittedSize: number; stillTooWide: boolean } | null>(null);
  const [ready, setReady] = useState(false);
  const [rendering, setRendering] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const regionError =
    replacement.length === 0 && selected !== null ? 'Type the replacement text.' : null;
  const lengthError = replacement.length > MAX_REPLACEMENT_LENGTH ? `Keep it under ${MAX_REPLACEMENT_LENGTH} characters.` : null;
  const currentPage = pages.find((page) => page.pageNumber === pageNumber) ?? null;
  const canRun =
    ready && !busy && file !== null && selected !== null && replacement.trim().length > 0 && lengthError === null;

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    let loading: { destroy: () => Promise<void> } | null = null;
    async function draw() {
      setRendering(true);
      const pdfjs = await import('pdfjs-dist');
      const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
      const task = pdfjs.getDocument({ data: new Uint8Array(await file!.arrayBuffer()), useSystemFonts: false });
      loading = task;
      const doc = await task.promise;
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(1.6, 900 / base.width);
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) return;
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      page.cleanup();
      setRendering(false);
    }
    void draw().catch(() => {
      if (!cancelled) {
        setRendering(false);
        setError('This page could not be rendered for editing.');
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
      void loading?.destroy();
    };
  }, [file, pageNumber]);

  useEffect(() => setSelected(null), [pageNumber]);

  async function choose(chosen: File) {
    setFile(chosen);
    setPages([]);
    setPageCount(null);
    setPageNumber(1);
    setSelected(null);
    setReplacement('');
    setOut(null);
    setPhase('idle');
    setError(null);
    const bytes = new Uint8Array(await chosen.arrayBuffer());
    const count = await countPdfPages(bytes);
    setPageCount(count);
    if (count === null) {
      setError('That file could not be read as a PDF. It may be damaged; try Repair first.');
      setPhase('error');
      return;
    }
    const result = await readPdfTextRegions(chosen.name, bytes, (done, total) =>
      setProgress(`Reading page ${done} of ${total}…`),
    );
    if (!result.ok) {
      setError(result.message);
      setPhase('error');
      return;
    }
    setPages(result.pages);
  }

  async function run() {
    if (!file || selected === null || currentPage === null) return;
    const region = currentPage.regions[selected.regionIndex];
    if (!region) return;
    setPhase('working');
    setError(null);
    try {
      const result = await editPdfLine(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        {
          pageNumber,
          region: { x: region.x, y: region.y, width: region.width, size: region.size },
          replacement,
        },
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, fittedSize: result.fittedSize, stillTooWide: result.stillTooWide });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The line could not be edited.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-edited.pdf`);
  }

  const scale = currentPage ? Math.min(1.6, 900 / currentPage.width) : 1;
  const canvasWidth = currentPage ? Math.ceil(currentPage.width * scale) : 0;
  const canvasHeight = currentPage ? Math.ceil(currentPage.height * scale) : 0;

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="edit-text-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF whose text you want to edit"
        hint="It stays on this device. Works on text pages only; the replacement font is approximate."
        buttonLabel="Choose a PDF"
        disabled={!ready}
        selectedFile={file ? { name: file.name, size: file.size, detail: pageCount === null ? undefined : `${pageCount} pages` } : null}
        onClear={() => {
          setFile(null);
          setPages([]);
          setPageCount(null);
          setPageNumber(1);
          setSelected(null);
          setReplacement('');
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
          <div className="form__row">
            <div className="field">
              <span className="field__label">Page {pageNumber} of {pageCount}</span>
              <div className="drop-bar__actions">
                <button type="button" className="btn btn--secondary" disabled={pageNumber <= 1 || busy} onClick={() => setPageNumber(pageNumber - 1)}>Previous</button>
                <button type="button" className="btn btn--secondary" disabled={pageNumber >= pageCount || busy} onClick={() => setPageNumber(pageNumber + 1)}>Next</button>
              </div>
            </div>
          </div>

          {currentPage && currentPage.regions.length === 0 ? (
            <p className="note">
              Page {pageNumber} has no selectable text — it is probably a scan. Run the OCR tool
              first, then edit the recognised copy.
            </p>
          ) : (
            <div className="redact-stage">
              <canvas ref={canvasRef} aria-label={`Page ${pageNumber} preview`} />
              <div className="redact-overlay">
                {currentPage?.regions.map((region, index) => {
                  const isSelected = selected?.regionIndex === index;
                  return (
                    <button
                      key={`${index}-${region.x}`}
                      type="button"
                      className={isSelected ? 'redact-box' : 'text-layer-line'}
                      aria-label={`Edit line: ${region.text}`}
                      style={
                        canvasWidth
                          ? {
                              left: `${(region.x / currentPage.width) * 100}%`,
                              top: `${((currentPage.height - region.y - region.size) / currentPage.height) * 100}%`,
                              width: `${(region.width / currentPage.width) * 100}%`,
                              height: `${(region.size / currentPage.height) * 100}%`,
                            }
                          : undefined
                      }
                      onClick={() => {
                        setSelected({ regionIndex: index, original: region.text });
                        setReplacement(region.text);
                        setOut(null);
                        setPhase('idle');
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {selected !== null && (
            <div className="field">
              <label className="field__label" htmlFor="edit-text-replacement">
                Replacement for “{selected.original.slice(0, 60)}”
              </label>
              <input
                id="edit-text-replacement"
                className="input"
                type="text"
                value={replacement}
                maxLength={MAX_REPLACEMENT_LENGTH}
                aria-invalid={lengthError ? 'true' : undefined}
                aria-describedby="edit-text-help"
                onChange={(event) => {
                  setReplacement(event.target.value);
                  setOut(null);
                  setPhase('idle');
                }}
              />
              <p id="edit-text-help" className="field__hint">
                {lengthError ?? 'The replacement shrinks to fit the original width if it is longer.'}
              </p>
            </div>
          )}

          <p>
            <button type="button" className="btn btn--primary" disabled={!canRun} onClick={() => void run()}>
              {busy ? 'Editing…' : 'Replace the line'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && (progress || rendering ? progress || 'Drawing the page…' : 'Click a line of text on the page to edit it.')}
        {phase === 'working' && 'Editing the line…'}
        {phase === 'done' && out && `Replaced the line at ${out.fittedSize} points.`}
        {phase === 'error' && 'The line was not edited. The reason is below.'}
      </p>

      {error && <div className="note note--danger"><h2>What happened</h2><p>{error}</p></div>}

      {out && (
        <section className="card stack" aria-labelledby="edit-text-result-heading">
          <h2 id="edit-text-result-heading">Your edited PDF</h2>
          {out.stillTooWide && (
            <p className="note note--warning">
              The replacement is longer than the original line even at the smallest size, so it
              may reach past the margin. Shorten the text and try again.
            </p>
          )}
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename={`${file?.name.replace(/\.pdf$/i, '') ?? 'document'}-edited.pdf`} />
          <p className="muted">
            The replacement is drawn in Helvetica, which may look different from the original
            font, and the edit is permanent. The original file on your device is untouched.
          </p>
        </section>
      )}
    </div>
  );
}
