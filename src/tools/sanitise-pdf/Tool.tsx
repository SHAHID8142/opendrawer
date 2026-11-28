// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for sanitise-pdf: strip scripts, attachments, launch actions and metadata, and show
// exactly what was removed.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { countPdfPages } from '../../lib/pdf';
import { sanitisePdf } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [stripLinks, setStripLinks] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; removed: string[] } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  async function choose(chosen: File) {
    setFile(chosen);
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
    if (!file) return;
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const result = await sanitisePdf(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        { stripExternalLinks: stripLinks },
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, removed: result.removed });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The file could not be sanitised.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-sanitised.pdf`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="sanitise-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to sanitise"
        hint="It stays on this device. The file is rebuilt without scripts, attachments, XFA and metadata."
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
            <legend>Options</legend>
            <label className="checkbox" htmlFor="sanitise-links">
              <input
                id="sanitise-links"
                type="checkbox"
                checked={stripLinks}
                disabled={busy}
                onChange={(event) => {
                  setStripLinks(event.target.checked);
                  setOut(null);
                  setPhase('idle');
                }}
              />
              <span>
                Remove external links
                <span className="field__hint">
                  Deletes link annotations that open web addresses. Off by default; turn it on for
                  files you do not trust.
                </span>
              </span>
            </label>
          </fieldset>
          <p>
            Always removed: JavaScript and open actions, embedded file attachments, XFA forms,
            annotations that launch or import other files, and document metadata.
          </p>
          <p>
            <button type="button" className="btn btn--primary" disabled={!ready || busy} onClick={() => void run()}>
              {busy ? 'Sanitising…' : 'Sanitise the PDF'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && `${pageCount ?? 0} pages ready.`}
        {phase === 'working' && 'Rebuilding the file without the hazards…'}
        {phase === 'done' && out && `Sanitised: ${out.removed.length} kind${out.removed.length === 1 ? '' : 's'} of content removed.`}
        {phase === 'error' && 'The file was not sanitised. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="sanitise-result-heading">
          <h2 id="sanitise-result-heading">What was removed</h2>
          <ul>
            {out.removed.map((row) => (
              <li key={row}>{row}</li>
            ))}
          </ul>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the sanitised PDF
            </button>
          </p>
          <ResultPreviewButton
            bytes={out.bytes}
            filename={`${file?.name.replace(/\.pdf$/i, '') ?? 'document'}-sanitised.pdf`}
          />
          <p className="note note--danger">
            Digital signatures stop being valid, because every byte of the file is rewritten.
          </p>
          <p className="muted">
            The cleaned file is a re-save with the same visible pages. Compare it against the
            original before you rely on it.
          </p>
        </section>
      )}
    </div>
  );
}
