// SPDX-License-Identifier: AGPL-3.0-or-later
// The state machine behind whiteout: the chosen file, the boxes drawn on each page, the render of
// the current page and the write at the end. The component below it is layout only.

import { useEffect, useRef, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { countPdfPages } from '../../lib/pdf';
import { applyWhiteout, totalAreas, type NormalizedRect, type Point } from './engine';

export type Phase = 'idle' | 'working' | 'done' | 'error';
export type Out = { bytes: Uint8Array; pages: number; paintedPages: number; areas: number };

export interface Whiteout {
  file: File | null;
  pageCount: number | null;
  pageNumber: number;
  rects: Record<number, NormalizedRect[]>;
  pageRects: NormalizedRect[];
  areas: number;
  phase: Phase;
  error: string | null;
  out: Out | null;
  ready: boolean;
  rendering: boolean;
  busy: boolean;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  choose: (chosen: File) => Promise<void>;
  clear: () => void;
  run: () => Promise<void>;
  save: () => void;
  goTo: (page: number) => void;
  undo: () => void;
  clearPage: () => void;
  addRect: (rect: NormalizedRect) => void;
  canvasPoint: (clientX: number, clientY: number) => Point;
}

export function useWhiteout(): Whiteout {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [rects, setRects] = useState<Record<number, NormalizedRect[]>>({});
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<Out | null>(null);
  const [ready, setReady] = useState(false);
  const [rendering, setRendering] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';
  const areas = totalAreas(rects);
  const pageRects = rects[pageNumber] ?? [];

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

  /** Turns a pointer position into canvas pixels, so the drawn box lands where the finger is. */
  function canvasPoint(clientX: number, clientY: number): Point {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const box = canvas.getBoundingClientRect();
    return {
      x: ((clientX - box.left) / box.width) * canvas.width,
      y: ((clientY - box.top) / box.height) * canvas.height,
    };
  }

  function clear() {
    setFile(null);
    setPageCount(null);
    setPageNumber(1);
    setRects({});
    setOut(null);
    setPhase('idle');
    setError(null);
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

  return {
    file,
    pageCount,
    pageNumber,
    rects,
    pageRects,
    areas,
    phase,
    error,
    out,
    ready,
    rendering,
    busy,
    canvasRef,
    choose,
    clear,
    run,
    save,
    goTo: (page) => setPageNumber(page),
    undo: () => setRects((current) => ({ ...current, [pageNumber]: (current[pageNumber] ?? []).slice(0, -1) })),
    clearPage: () => setRects((current) => ({ ...current, [pageNumber]: [] })),
    addRect: (rect) => setRects((current) => ({ ...current, [pageNumber]: [...(current[pageNumber] ?? []), rect] })),
    canvasPoint,
  };
}
