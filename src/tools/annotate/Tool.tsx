// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for annotate: pick a mark kind, drag boxes on the rendered page, download.
import { useEffect, useRef, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { countPdfPages } from '../../lib/pdf';
import {
  applyMarks,
  normalizeRect,
  totalMarks,
  type AnnotateRect,
  type MarkMode,
  type Point,
} from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

const MODES: { value: MarkMode; label: string }[] = [
  { value: 'highlight', label: 'Highlight' },
  { value: 'underline', label: 'Underline' },
  { value: 'strike', label: 'Strikethrough' },
];

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [mode, setMode] = useState<MarkMode>('highlight');
  const [rects, setRects] = useState<Record<number, AnnotateRect[]>>({});
  const [drag, setDrag] = useState<{ start: Point; end: Point; width: number; height: number } | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; pages: number; markedPages: number; marks: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [rendering, setRendering] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';
  const marks = totalMarks(rects);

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
        setError('This page could not be rendered for annotation.');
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
    if (!file || marks === 0) return;
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const result = await applyMarks({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, {
        mode,
        byPage: rects,
      });
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut(result);
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The marks could not be written.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-annotated.pdf`);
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
      <FileDrop
        id="annotate-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to mark up"
        hint="It stays on this device. Marks are drawn into the page content — they are not removable annotation objects."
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
              <span className="field__label">Mark kind</span>
              <div className="cluster">
                {MODES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className="btn btn--secondary"
                    aria-pressed={mode === option.value}
                    disabled={busy}
                    onClick={() => {
                      setMode(option.value);
                      setOut(null);
                      setPhase('idle');
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span className="field__label">Page {pageNumber} of {pageCount}</span>
              <div className="drop-bar__actions">
                <button type="button" className="btn btn--secondary" disabled={pageNumber <= 1} onClick={() => setPageNumber(pageNumber - 1)}>Previous</button>
                <button type="button" className="btn btn--secondary" disabled={pageNumber >= pageCount} onClick={() => setPageNumber(pageNumber + 1)}>Next</button>
              </div>
            </div>
            <div className="field">
              <span className="field__label">{pageRects.length} mark{pageRects.length === 1 ? '' : 's'} on this page</span>
              <div className="drop-bar__actions">
                <button type="button" className="btn btn--secondary" disabled={pageRects.length === 0} onClick={() => setRects({ ...rects, [pageNumber]: pageRects.slice(0, -1) })}>Undo last</button>
                <button type="button" className="btn btn--secondary" disabled={pageRects.length === 0} onClick={() => setRects({ ...rects, [pageNumber]: [] })}>Clear this page</button>
              </div>
            </div>
          </div>

          <div
            className="redact-stage"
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
            <div className="redact-overlay">
              {pageRects.map((rect, index) => (
                <span
                  key={`${index}-${rect.x}`}
                  className="redact-box"
                  style={canvasRef.current ? {
                    left: `${rect.x * 100}%`,
                    top: `${(1 - rect.y - rect.height) * 100}%`,
                    width: `${rect.width * 100}%`,
                    height: `${rect.height * 100}%`,
                  } : undefined}
                />
              ))}
              {stageRect && <span className="redact-box" style={stageRect} />}
            </div>
          </div>
          <p className="field__hint">
            Drag across the page with {MODES.find((option) => option.value === mode)?.label.toLowerCase()} selected. Switch kinds between drags.
          </p>

          <p>
            <button type="button" className="btn btn--primary" disabled={!ready || busy || marks === 0} onClick={() => void run()}>
              {busy ? 'Writing the marks…' : `Apply ${marks} mark${marks === 1 ? '' : 's'}`}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && (rendering ? 'Drawing the page…' : 'Drag a box over the text to mark.')}
        {phase === 'working' && 'Writing the marks…'}
        {phase === 'done' && out && `Wrote ${out.marks} mark${out.marks === 1 ? '' : 's'} on ${out.markedPages} page${out.markedPages === 1 ? '' : 's'}.`}
        {phase === 'error' && 'The marks were not written. The reason is below.'}
      </p>

      {error && <div className="note note--danger"><h2>What happened</h2><p>{error}</p></div>}

      {out && (
        <section className="card stack" aria-labelledby="annotate-result-heading">
          <h2 id="annotate-result-heading">Your marked-up PDF</h2>
          <p className="result-summary">
            <span>{out.markedPages} of {out.pages} pages marked</span>
            <span>{out.marks} marks</span>
          </p>
          <p><button type="button" className="btn btn--primary" onClick={save}>Download the PDF</button></p>
          <p className="muted">
            Marks are part of the page content: they cannot be removed or edited afterwards, and
            they are not PDF annotation objects. Sticky notes are not offered yet.
          </p>
        </section>
      )}
    </div>
  );
}
