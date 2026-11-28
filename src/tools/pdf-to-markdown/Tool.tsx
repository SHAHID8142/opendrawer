// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for pdf-to-markdown: extract with heading/bullet guesses, copy or download the .md.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { countPdfPages } from '../../lib/pdf';
import { pdfToMarkdown } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [markdown, setMarkdown] = useState<{ text: string; pages: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  async function choose(chosen: File) {
    setFile(chosen);
    setMarkdown(null);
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
    setMarkdown(null);
    setCopied(false);
    try {
      const result = await pdfToMarkdown(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        {},
        (done, total) => setProgress(`Page ${done} of ${total}…`),
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setMarkdown({ text: result.markdown, pages: result.pageCount });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The Markdown could not be produced.');
      setPhase('error');
    }
  }

  async function copy() {
    if (!markdown) return;
    await navigator.clipboard.writeText(markdown.text);
    setCopied(true);
  }

  function save() {
    if (!markdown || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    const blob = new Blob([markdown.text], { type: 'text/markdown;charset=utf-8' });
    downloadBlob(blob, `${base}.md`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="markdown-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to convert to Markdown"
        hint="It stays on this device. Headings are guessed from font sizes; images and tables are skipped."
        buttonLabel="Choose a PDF"
        disabled={!ready}
        selectedFile={file ? { name: file.name, size: file.size, detail: pageCount === null ? undefined : `${pageCount} pages` } : null}
        onClear={() => {
          setFile(null);
          setPageCount(null);
          setMarkdown(null);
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
              {busy ? 'Converting…' : 'Convert to Markdown'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && pageCount !== null && `${pageCount} pages ready.`}
        {phase === 'working' && progress}
        {phase === 'done' && markdown && `Converted ${markdown.pages} pages to ${formatBytes(markdown.text.length)} of Markdown.`}
        {phase === 'error' && 'The file was not converted. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {phase === 'done' && markdown !== null && (
        <section className="card stack" aria-labelledby="markdown-result-heading">
          <h2 id="markdown-result-heading">Your Markdown</h2>
          <p className="result-summary">
            <span>{markdown.pages} pages</span>
            <span>{formatBytes(markdown.text.length)}</span>
          </p>
          <p className="muted">
            Headings are guessed from font sizes and bullets from leading dashes or numbers.
            Tables, images and inline bold or italic do not survive — read the result before you
            rely on it.
          </p>
          <div className="field">
            <label className="field__label" htmlFor="markdown-output">
              Converted Markdown
            </label>
            <textarea
              id="markdown-output"
              className="input textarea"
              rows={14}
              readOnly
              value={markdown.text}
            />
          </div>
          <p className="cluster">
            <button type="button" className="btn btn--primary" onClick={save}>
              Download as .md
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                void copy();
              }}
            >
              {copied ? 'Copied' : 'Copy to clipboard'}
            </button>
          </p>
        </section>
      )}
    </div>
  );
}
