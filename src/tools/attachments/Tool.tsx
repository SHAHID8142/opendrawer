// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for attachments: embed files inside a PDF, or extract embedded files back out.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { zipStore } from '../../lib/zip';
import { attachFilesToPdf, extractEmbeddedFiles } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';
type Mode = 'add' | 'extract';

export default function Tool() {
  const [mode, setMode] = useState<Mode>('add');
  const [pdf, setPdf] = useState<File | null>(null);
  const [toAttach, setToAttach] = useState<File[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [attached, setAttached] = useState<number | null>(null);
  const [extracted, setExtracted] = useState<{ name: string; bytes: Uint8Array }[] | null>(null);
  const [out, setOut] = useState<Uint8Array | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  function reset(mode: Mode) {
    setMode(mode);
    setPdf(null);
    setToAttach([]);
    setAttached(null);
    setExtracted(null);
    setOut(null);
    setPhase('idle');
    setError(null);
  }

  async function run() {
    if (!pdf) return;
    setPhase('working');
    setError(null);
    setAttached(null);
    setExtracted(null);
    setOut(null);
    try {
      const bytes = new Uint8Array(await pdf.arrayBuffer());
      if (mode === 'add') {
        const files = await Promise.all(
          toAttach.map(async (file) => ({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) })),
        );
        const result = await attachFilesToPdf({ name: pdf.name, bytes }, files);
        if (!result.ok) {
          setError(result.message);
          setPhase('error');
          return;
        }
        setOut(result.bytes);
        setAttached(result.attached);
        setPhase('done');
        return;
      }
      const result = await extractEmbeddedFiles({ name: pdf.name, bytes });
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setExtracted(result.files);
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The attachments could not be processed.');
      setPhase('error');
    }
  }

  function savePdf() {
    if (!out || !pdf) return;
    const base = pdf.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out, 'application/pdf'), `${base}-with-attachments.pdf`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="cluster" role="tablist" aria-label="Choose direction">
        <button type="button" className="btn btn--secondary" aria-pressed={mode === 'add'} disabled={busy} onClick={() => reset('add')}>
          Embed files in a PDF
        </button>
        <button type="button" className="btn btn--secondary" aria-pressed={mode === 'extract'} disabled={busy} onClick={() => reset('extract')}>
          Extract embedded files
        </button>
      </div>

      <FileDrop
        id="attachments-pdf-input"
        accept="application/pdf,.pdf"
        label={mode === 'add' ? 'Choose the PDF that will carry the files' : 'Choose the PDF with embedded files'}
        hint="It stays on this device."
        buttonLabel="Choose a PDF"
        disabled={!ready || busy}
        selectedFile={pdf ? { name: pdf.name, size: pdf.size } : null}
        onClear={() => {
          setPdf(null);
          setToAttach([]);
          setAttached(null);
          setExtracted(null);
          setOut(null);
          setPhase('idle');
          setError(null);
        }}
        onFiles={(chosen) => {
          const first = chosen[0];
          if (first) setPdf(first);
        }}
      />

      {mode === 'add' && pdf && (
        <div className="card stack">
          <FileDrop
            id="attachments-files-input"
            accept="*/*"
            multiple
            label="Choose the files to embed"
            hint="Up to 10 files, 25 MB each. They ride inside the PDF, exactly as they are."
            buttonLabel="Choose files"
            disabled={!ready || busy}
            previewFiles={toAttach}
            onFiles={(chosen) => {
              setToAttach(chosen);
              setAttached(null);
              setOut(null);
              setPhase('idle');
            }}
            onClear={() => {
              setToAttach([]);
              setOut(null);
              setPhase('idle');
            }}
          />
          {toAttach.length > 0 && (
            <p className="muted">
              {toAttach.length} file{toAttach.length === 1 ? '' : 's'} chosen ({formatBytes(toAttach.reduce((sum, f) => sum + f.size, 0))}).
            </p>
          )}
          <p>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!ready || busy || toAttach.length === 0}
              onClick={() => void run()}
            >
              {busy ? 'Embedding…' : 'Embed the files'}
            </button>
          </p>
        </div>
      )}

      {mode === 'extract' && pdf && (
        <div className="card">
          <p>
            <button type="button" className="btn btn--primary" disabled={!ready || busy} onClick={() => void run()}>
              {busy ? 'Extracting…' : 'Extract the embedded files'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !pdf && 'No file yet. Choose a PDF to begin.'}
        {phase === 'working' && (mode === 'add' ? 'Embedding the files…' : 'Reading the attachments…')}
        {phase === 'done' && attached !== null && `Embedded ${attached} file${attached === 1 ? '' : 's'}.`}
        {phase === 'done' && extracted !== null && (extracted.length === 0 ? 'This PDF carries no embedded files.' : `Found ${extracted.length} embedded file${extracted.length === 1 ? '' : 's'}.`)}
        {phase === 'error' && 'The attachments were not processed. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {phase === 'done' && out && (
        <section className="card stack" aria-labelledby="attachments-result-heading">
          <h2 id="attachments-result-heading">Your PDF with embedded files</h2>
          <p>
            <button type="button" className="btn btn--primary" onClick={savePdf}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out} filename={`${pdf?.name.replace(/\.pdf$/i, '') ?? 'document'}-with-attachments.pdf`} />
          <p className="muted">
            Embedded files travel inside the PDF. Email services and virus scanners may flag or
            strip PDFs that carry attachments.
          </p>
        </section>
      )}

      {phase === 'done' && extracted !== null && extracted.length > 0 && (
        <section className="card stack" aria-labelledby="attachments-extract-heading">
          <h2 id="attachments-extract-heading">Embedded files</h2>
          <ul className="converted-list">
            {extracted.map((file) => (
              <li key={file.name}>
                <span>
                  <strong>{file.name}</strong>
                  <br />
                  <span className="muted">{formatBytes(file.bytes.length)}</span>
                </span>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => downloadBlob(bytesToBlob(file.bytes, 'application/octet-stream'), file.name)}
                >
                  Download
                </button>
              </li>
            ))}
          </ul>
          {extracted.length > 1 && (
            <p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  const bytes = extracted.map((file) => ({ name: file.name, bytes: file.bytes }));
                  downloadBlob(zipStore(bytes), 'attachments.zip');
                }}
              >
                Download all as .zip
              </button>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
