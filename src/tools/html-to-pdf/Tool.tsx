// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for html-to-pdf: render a local HTML file in a sandboxed iframe and hand off to the
// browser's own print dialog, where Save as PDF lives. The tool never produces the PDF.
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { buildPrintableDocument } from './engine';

type Phase = 'idle' | 'ready' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [document, setDocument] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => setReady(true), []);

  const frameSrc = useMemo(() => document ?? undefined, [document]);

  async function choose(chosen: File) {
    setFile(chosen);
    setDocument(null);
    setError(null);
    try {
      const text = await chosen.text();
      const result = buildPrintableDocument(text);
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setDocument(result.document);
      setPhase('ready');
    } catch {
      setError('That file could not be read as text. Is it an HTML file?');
      setPhase('error');
    }
  }

  function openPrintDialog() {
    frameRef.current?.contentWindow?.focus();
    frameRef.current?.contentWindow?.print();
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="note note--warning">
        <p>
          <strong>This tool does not write a PDF itself.</strong> It renders your HTML below and
          opens your browser's print dialog — choose <strong>Save as PDF</strong> there. Page
          headers, footers and background colours depend on the print options you pick.
        </p>
      </div>

      <FileDrop
        id="html-input"
        accept=".html,.htm,text/html"
        label="Choose a local HTML file"
        hint="It stays on this device. Scripts inside the file are stripped and blocked."
        buttonLabel="Choose an HTML file"
        disabled={!ready}
        selectedFile={file ? { name: file.name, size: file.size } : null}
        onClear={() => {
          setFile(null);
          setDocument(null);
          setPhase('idle');
          setError(null);
        }}
        onFiles={(chosen) => {
          const first = chosen[0];
          if (first) void choose(first);
        }}
      />

      {document !== null && (
        <div className="card stack">
          <p className="muted">
            Scripts, event handlers and javascript: links are removed before rendering, and the
            site's content-security policy blocks scripts anyway.
          </p>
          <iframe
            ref={frameRef}
            title={`Print preview of ${file?.name ?? 'the file'}`}
            sandbox="allow-modals"
            srcDoc={frameSrc}
            className="html-preview"
          />
          <p>
            <button type="button" className="btn btn--primary" onClick={openPrintDialog}>
              Open the print dialog
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose an HTML file to begin.'}
        {phase === 'ready' && document !== null && 'Preview ready below. Use the print dialog to save it as a PDF.'}
        {phase === 'error' && 'The file could not be prepared. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
