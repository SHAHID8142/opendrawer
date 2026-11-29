// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for docx-to-text: a Word document in, its words out as Markdown or plain text.
import { useEffect, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { docxToText, type DocxTextFormat } from './engine';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<DocxTextFormat>('markdown');
  const [out, setOut] = useState<{ text: string; paragraphs: number; headings: number } | null>(null);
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
    const result = await docxToText(new Uint8Array(await file.arrayBuffer()), format);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setOut({ text: result.text, paragraphs: result.paragraphs, headings: result.headings });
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
            <label className="field__label" htmlFor="docx-file">
              Choose a Word document
            </label>
            <input
              id="docx-file"
              className="input"
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              disabled={!ready || busy}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setOut(null);
                setError('');
              }}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="docx-format">
              Output
            </label>
            <select id="docx-format" className="select" value={format} onChange={(event) => setFormat(event.target.value as DocxTextFormat)}>
              <option value="markdown">Markdown (# for headings)</option>
              <option value="text">Plain text</option>
            </select>
          </div>
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || busy || !file} onClick={() => void run()}>
            {busy ? 'Reading…' : 'Extract the text'}
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!file && 'No document yet. Choose a .docx file.'}
        {error && 'The text was not extracted. The reason is below.'}
        {out && `${out.paragraphs} paragraphs, ${out.headings} headings.`}
        {notice && ` ${notice}`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="docx-text-result">
          <h2 id="docx-text-result">The text</h2>
          <div className="field">
            <label className="field__label" htmlFor="docx-text-out">
              Result
            </label>
            <textarea id="docx-text-out" className="textarea textarea--mono" rows={14} value={out.text} readOnly />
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
                const name = (file?.name ?? 'document').replace(/\.docx$/i, '');
                downloadBlob(bytesToBlob(new TextEncoder().encode(out.text), 'text/plain;charset=utf-8'), `${name}.${extension}`);
              }}
            >
              Download .{format === 'markdown' ? 'md' : 'txt'}
            </button>
          </p>
          <p className="muted">
            Headings come from Word&apos;s own styles. Bold, italic, colour, tables, images, footnotes and page layout are
            not recreated — this is the text of the document, in order.
          </p>
        </section>
      )}
    </div>
  );
}
