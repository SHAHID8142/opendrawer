// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for whiteout: draw white boxes on a rendered page. It only paints over — the
// warnings on this page are the product.
import { useEffect, useRef, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { countPdfPages } from '../../lib/pdf';
import { applyWhiteout, normalizeRect, totalAreas, type NormalizedRect, type Point } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [rects, setRects] = useState<Record<number, NormalizedRect[]>>({});
  const [drag, setDrag] = useState<{ start: Point; end: Point; width: number; height: number } | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; pages: number; paintedPages: number; areas: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [rendering, setRendering] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';
  const areas = totalAreas(rects);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    let loading: { destroy: () => Promise<void> } | null = null;
    async function draw() {
      setRendering(true);
      const pdfjs = await import('pdfjs-dist');
      const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
      const task = pdfjs.getDocument({ data: new Uint8Array(await file!.arrayBuffer()), useSystemFonts: false, standardFontDataUrl: '/standard-fonts/' });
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
        setError('This page could not be rendered for whiteout.');
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
      void loading?.destroy();
    };
  }, [file, pageNumber]);

  function canvasPoint(event: React.PointerEvent<HTMLDivElement>): Point {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const box = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * canvas.width,
      y: ((event.clientY - box.top) / box.height) * canvas.height,
    };
  }

  async function choose(chosen: File) {
    setFile(chosen);
    setPageCount(null);
    setPageNumber(1);
    setRects({});
    setOut(null);
    setPhase('idle');
    setError(null);
    const count = await countPdfPages(new Uint8Array(await chosen.arrayBuffer()));
    setPageCount(count);
    if (count === null) {
      setError('That file could not be read as a PDF. It may be damaged; try Repair first.');
      setPhase('error');
    }
  }

  async function run() {
    if (!file || areas === 0) return;
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const result = await applyWhiteout({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, rects);
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut(result);
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The file could not be written.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-whiteout.pdf`);
  }

  const pageRects = rects[pageNumber] ?? [];
  const stageRect = drag && canvasRef.current
    ? {
        left: `${(Math.min(drag.start.x, drag.end.x) / drag.width) * 100}%`,
        top: `${(Math.min(drag.start.y, drag.end.y) / drag.height) * 100}%`,
        width: `${(Math.abs(drag.end.x - drag.start.x) / drag.width) * 100}%`,
        height: `${(Math.abs(drag.end.y - drag.start.y) / drag.height) * 100}%`,
      }
    : null;

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="note note--danger">
        <p>
          <strong>Whiteout only paints white over the page.</strong> The text and images
          underneath stay in the file and can still be copied or extracted. If the content must
          be destroyed, use <strong>Redact</strong> instead — it removes the content for real.
        </p>
      </div>

      <FileDrop
        id="whiteout-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to paint over"
        hint="It stays on this device. Whiteout covers; it never removes."
        buttonLabel="Choose a PDF"
        disabled={!ready}
        selectedFile={file ? { name: file.name, size: file.size, detail: pageCount === null ? undefined : `${pageCount} pages` } : null}
        onClear={() => {
          setFile(null);
          setPageCount(null);
          setPageNumber(1);
          setRects({});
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
                <button type="button" className="btn btn--secondary" disabled={pageNumber <= 1} onClick={() => setPageNumber(pageNumber - 1)}>Previous</button>
                <button type="button" className="btn btn--secondary" disabled={pageNumber >= pageCount} onClick={() => setPageNumber(pageNumber + 1)}>Next</button>
              </div>
            </div>
            <div className="field">
              <span className="field__label">{pageRects.length} box{pageRects.length === 1 ? '' : 'es'} on this page</span>
              <div className="drop-bar__actions">
                <button type="button" className="btn btn--secondary" disabled={pageRects.length === 0} onClick={() => setRects({ ...rects, [pageNumber]: pageRects.slice(0, -1) })}>Undo last</button>
                <button type="button" className="btn btn--secondary" disabled={pageRects.length === 0} onClick={() => setRects({ ...rects, [pageNumber]: [] })}>Clear this page</button>
              </div>
            </div>
          </div>

          <div
            className="whiteout-stage"
            onPointerDown={(event) => {
              if (rendering || busy) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const point = canvasPoint(event);
              const canvas = canvasRef.current!;
              setDrag({ start: point, end: point, width: canvas.width, height: canvas.height });
            }}
            onPointerMove={(event) => {
              if (!drag) return;
              setDrag({ ...drag, end: canvasPoint(event) });
            }}
            onPointerUp={(event) => {
              if (!drag) return;
              const end = canvasPoint(event);
              const rect = normalizeRect(drag.start, end, drag.width, drag.height);
              if (rect) setRects((current) => ({ ...current, [pageNumber]: [...(current[pageNumber] ?? []), rect] }));
              setDrag(null);
            }}
          >
            <canvas ref={canvasRef} aria-label={`Page ${pageNumber} preview`} />
            <div className="whiteout-overlay">
              {pageRects.map((rect, index) => {
                const canvas = canvasRef.current;
                return (
                  <span
                    key={`${index}-${rect.x}`}
                    className="whiteout-box"
                    style={canvas ? {
                      left: `${rect.x * 100}%`,
                      top: `${(1 - rect.y - rect.height) * 100}%`,
                      width: `${rect.width * 100}%`,
                      height: `${rect.height * 100}%`,
                    } : undefined}
                  />
                );
              })}
              {stageRect && <span className="whiteout-box" style={stageRect} />}
            </div>
          </div>
          <p className="field__hint">
            Drag across the page to paint a white box. Remember: whatever is under the box stays
            inside the file.
          </p>

          <p>
            <button type="button" className="btn btn--primary" disabled={!ready || busy || areas === 0} onClick={() => void run()}>
              {busy ? 'Painting…' : `Paint ${areas} box${areas === 1 ? '' : 'es'} white`}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && (rendering ? 'Drawing the page…' : 'Drag a box over anything to cover.')}
        {phase === 'working' && 'Painting the boxes…'}
        {phase === 'done' && out && `Painted ${out.areas} box${out.areas === 1 ? '' : 'es'} on ${out.paintedPages} page${out.paintedPages === 1 ? '' : 's'}. The content underneath is still in the file.`}
        {phase === 'error' && 'The boxes were not painted. The reason is below.'}
      </p>

      {error && <div className="note note--danger"><h2>What happened</h2><p>{error}</p></div>}

      {out && (
        <section className="card stack" aria-labelledby="whiteout-result-heading">
          <h2 id="whiteout-result-heading">Your PDF with white boxes</h2>
          <p className="note note--danger">
            <strong>The covered content is still inside this file.</strong> Copy-paste, text
            extraction and search will find it. Use Redact when content must be destroyed.
          </p>
          <p className="result-summary">
            <span>{out.paintedPages} of {out.pages} pages painted</span>
            <span>{out.areas} boxes</span>
          </p>
          <p><button type="button" className="btn btn--primary" onClick={save}>Download the PDF</button></p>
          <p className="muted">The boxes are permanent; the original on your device is untouched.</p>
        </section>
      )}
    </div>
  );
}
