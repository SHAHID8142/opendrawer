// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for pptx-to-text: every slide's words, in order, as Markdown or plain text.
import { useEffect, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { pptxToText, type PptxTextFormat } from './engine';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<PptxTextFormat>('markdown');
  const [out, setOut] = useState<{ text: string; slides: number; lines: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => setReady(true), []);

  async function run() {
    if (!file) return;
    setBusy(true);
    setError('');
    setOut(null);
    const result = await pptxToText(new Uint8Array(await file.arrayBuffer()), format);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setOut({ text: result.text, slides: result.slides, lines: result.lines });
  }

  async function copy() {
    if (!out) return;
    try {
      await navigator.clipboard.writeText(out.text);
      setNotice('Copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; select the text and copy it.');
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="pptx-file">
              Choose a presentation
            </label>
            <input
              id="pptx-file"
              className="input"
              type="file"
              accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              disabled={!ready || busy}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setOut(null);
                setError('');
              }}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="pptx-format">
              Output
            </label>
            <select id="pptx-format" className="select" value={format} onChange={(event) => setFormat(event.target.value as PptxTextFormat)}>
              <option value="markdown">Markdown (one section per slide)</option>
              <option value="text">Plain text</option>
            </select>
          </div>
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || busy || !file} onClick={() => void run()}>
            {busy ? 'Reading…' : 'Extract the slides'}
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!file && 'No presentation yet. Choose a .pptx file.'}
        {error && 'The slides were not read. The reason is below.'}
        {out && `${out.slides} slides, ${out.lines} text lines.`}
        {notice && ` ${notice}`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="pptx-text-result">
          <h2 id="pptx-text-result">The slides</h2>
          <div className="field">
            <label className="field__label" htmlFor="pptx-text-out">
              Result
            </label>
            <textarea id="pptx-text-out" className="textarea textarea--mono" rows={14} value={out.text} readOnly />
          </div>
          <p className="cluster">
            <button type="button" className="btn btn--primary" onClick={() => void copy()}>
              Copy to clipboard
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                const extension = format === 'markdown' ? 'md' : 'txt';
                const name = (file?.name ?? 'slides').replace(/\.pptx$/i, '');
                downloadBlob(bytesToBlob(new TextEncoder().encode(out.text), 'text/plain;charset=utf-8'), `${name}.${extension}`);
              }}
            >
              Download .{format === 'markdown' ? 'md' : 'txt'}
            </button>
          </p>
          <p className="muted">
            Only text is read: images, charts, speaker notes, animations and theme colours are not part of the output.
            Slides with no text are skipped.
          </p>
        </section>
      )}
    </div>
  );
}
