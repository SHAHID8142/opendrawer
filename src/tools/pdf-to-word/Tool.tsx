// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for pdf-to-word: extract the text layer into a .docx download. A reconstruction,
// not a translation — the result always needs review.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { countPdfPages } from '../../lib/pdf';
import { pdfToWord } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; pages: number } | null>(null);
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
      const result = await pdfToWord(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        (done, total) => setProgress(`Page ${done} of ${total}…`),
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, pages: result.pageCount });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The .docx could not be produced.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    const blob = bytesToBlob(out.bytes, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    downloadBlob(blob, `${base}.docx`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="note note--danger">
        <p>
          <strong>This is a reconstruction, not a faithful conversion.</strong> Body text
          survives well; headings are guessed from font sizes; bold/italic runs, tables,
          images and layout do not survive at all. Always read the .docx before you rely on
          it.
        </p>
      </div>

      <FileDrop
        id="word-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to convert to Word"
        hint="It stays on this device. Scanned pages have no text — run OCR first."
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
              {busy ? 'Converting…' : 'Convert to .docx'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && progress}
        {phase === 'done' && out && `Converted ${out.pages} pages.`}
        {phase === 'error' && 'The file was not converted. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="word-result-heading">
          <h2 id="word-result-heading">Your Word document</h2>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the .docx
            </button>
          </p>
          <p className="muted">
            A reconstruction: body text survives, headings are guessed, and formatting, tables
            and images are lost. Keep the original PDF.
          </p>
        </section>
      )}
    </div>
  );
}
