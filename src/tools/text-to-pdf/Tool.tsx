// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for text-to-pdf: paste text or simple Markdown, get a paginated PDF.
import { useEffect, useState } from 'react';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { textToPdf } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

const SAMPLE = `# Weekly notes

- Ship the compare tool
- Check the print margins

Everything stays on this device.`;

export default function Tool() {
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; pages: number; overflowWords: boolean } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  async function run() {
    if (text.trim().length === 0) return;
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const result = await textToPdf({ name: 'notes.txt', text });
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, pages: result.info.pages, overflowWords: result.info.overflowWords });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The PDF could not be written.');
      setPhase('error');
    }
  }

  function save() {
    if (!out) return;
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), 'notes.pdf');
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="text-to-pdf-input">
            Your text
          </label>
          <textarea
            id="text-to-pdf-input"
            className="input textarea"
            rows={14}
            value={text}
            aria-describedby="text-to-pdf-help"
            placeholder={SAMPLE}
            onChange={(event) => {
              setText(event.target.value);
              setOut(null);
              setPhase('idle');
            }}
          />
          <p id="text-to-pdf-help" className="field__hint">
            Headings (#, ##, ###), bullets (- or *) and paragraphs are laid out; everything else is
            printed as-is. Latin letters only.
          </p>
        </div>
        <p className="cluster">
          <button
            type="button"
            className="btn btn--ghost"
            disabled={busy}
            onClick={() => {
              setText(SAMPLE);
              setOut(null);
              setPhase('idle');
            }}
          >
            Fill in a sample
          </button>
        </p>
        <p>
          <button type="button" className="btn btn--primary" disabled={!ready || busy || text.trim().length === 0} onClick={() => void run()}>
            {busy ? 'Writing…' : 'Write the PDF'}
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && text.trim().length === 0 && 'No text yet. Type or paste something.'}
        {phase === 'idle' && text.trim().length > 0 && `${text.trimEnd().split(/\r?\n/).length} lines ready.`}
        {phase === 'working' && 'Writing the PDF…'}
        {phase === 'done' && out && `Written: ${out.pages} page${out.pages === 1 ? '' : 's'}.`}
        {phase === 'error' && 'The PDF was not written. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="text-to-pdf-result-heading">
          <h2 id="text-to-pdf-result-heading">Your PDF</h2>
          {out.overflowWords && (
            <p className="note note--warning">
              Some single words were too wide for the page column; they were kept whole and may
              reach past the margin. Shorten or re-word them.
            </p>
          )}
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename="notes.pdf" />
          <p className="muted">Written in this tab. Nothing is stored after you close it.</p>
        </section>
      )}
    </div>
  );
}
