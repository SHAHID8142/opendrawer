// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for pdf-to-html: extract with heading/bullet guesses, download a standalone .html.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { countPdfPages } from '../../lib/pdf';
import { pdfToHtml } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ html: string; pages: number } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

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
      const result = await pdfToHtml(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        (done, total) => setProgress(`Page ${done} of ${total}…`),
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ html: result.html, pages: result.pageCount });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The HTML could not be produced.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    const blob = new Blob([out.html], { type: 'text/html;charset=utf-8' });
    downloadBlob(blob, `${base}.html`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="html-output-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to convert to HTML"
        hint="It stays on this device. Headings are guessed from font sizes; images and tables are skipped."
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
        <div className="card">
          <p>
            <button type="button" className="btn btn--primary" disabled={!ready || busy} onClick={() => void run()}>
              {busy ? 'Converting…' : 'Convert to HTML'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && progress}
        {phase === 'done' && out && `Converted ${out.pages} pages to ${formatBytes(out.html.length)} of HTML.`}
        {phase === 'error' && 'The file was not converted. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {phase === 'done' && out !== null && (
        <section className="card stack" aria-labelledby="html-result-heading">
          <h2 id="html-result-heading">Your HTML</h2>
          <p className="result-summary">
            <span>{out.pages} pages</span>
            <span>{formatBytes(out.html.length)}</span>
          </p>
          <p className="muted">
            Absolute layout becomes flowing text: headings guessed from font sizes, bullets from
            leading marks, everything escaped. Images and tables do not survive.
          </p>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download as .html
            </button>
          </p>
        </section>
      )}
    </div>
  );
}
