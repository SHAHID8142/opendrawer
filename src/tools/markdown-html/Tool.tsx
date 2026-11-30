// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for markdown-html: edit, preview in a sandboxed frame, download a self-contained file.
import { useEffect, useMemo, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { markdownToHtml, type HtmlExport } from './markdown';
import { previewDocument } from './preview';

export default function Tool() {
  const [markdown, setMarkdown] = useState('');
  const [exportAs, setExportAs] = useState<HtmlExport>('document');
  const [title, setTitle] = useState('Document');
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const result = useMemo(() => markdownToHtml(markdown, exportAs, title), [markdown, exportAs, title]);
  const preview = useMemo(() => (markdown.trim() === '' ? '' : previewDocument(markdown)), [markdown]);

  async function copy() {
    if (!result.ok) return;
    try {
      await navigator.clipboard.writeText(result.html);
      setNotice('HTML copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; download the file instead.');
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="markdown-input">
            Markdown
          </label>
          <textarea
            id="markdown-input"
            className="textarea textarea--mono"
            rows={12}
            value={markdown}
            disabled={!ready}
            spellCheck={false}
            placeholder={'# Title\n\nA paragraph with **bold** and a [link](https://example.org).\n\n- one\n- two'}
            onChange={(event) => {
              setMarkdown(event.target.value);
              setNotice('');
            }}
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="markdown-file">
              …or open a .md file
            </label>
            <input
              id="markdown-file"
              className="input"
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              disabled={!ready}
              onChange={async (event) => {
                const chosen = event.target.files?.[0];
                if (!chosen) return;
                setMarkdown(await chosen.text());
                setTitle(chosen.name.replace(/\.[^.]+$/, '') || 'Document');
                setNotice('');
              }}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="markdown-export">
              Output
            </label>
            <select id="markdown-export" className="select" value={exportAs} onChange={(event) => setExportAs(event.target.value as HtmlExport)}>
              <option value="document">A whole .html page</option>
              <option value="fragment">Just the HTML fragment</option>
            </select>
          </div>
        </div>
        {exportAs === 'document' && (
          <div className="field">
            <label className="field__label" htmlFor="markdown-title">
              Page title
            </label>
            <input id="markdown-title" className="input" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} />
          </div>
        )}
        <p className="cluster">
          <button
            type="button"
            className="btn btn--primary"
            disabled={!result.ok}
            onClick={() => {
              if (!result.ok) return;
              const name = (title || 'document').replace(/[^\w -]+/g, '').trim() || 'document';
              downloadBlob(bytesToBlob(new TextEncoder().encode(result.html), 'text/html;charset=utf-8'), `${name}.html`);
            }}
          >
            Download .html
          </button>
          <button type="button" className="btn btn--secondary" disabled={!result.ok} onClick={() => void copy()}>
            Copy the HTML
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={markdown === ''}
            onClick={() => {
              setMarkdown('');
              setNotice('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {markdown.trim() === '' && 'No Markdown yet. Type some, or open a .md file.'}
        {result.ok && `${result.words} words converted. Scripts and event handlers are removed from the output.`}
        {!result.ok && markdown.trim() !== '' && result.message}
        {notice && ` ${notice}`}
      </p>

      <section className="card stack" aria-labelledby="markdown-preview">
        <h2 id="markdown-preview">Preview</h2>
        {preview === '' ? (
          <p className="muted">The preview appears as soon as there is something to render.</p>
        ) : (
          // A sandboxed frame: no scripts, no same-origin access, nothing can reach this page.
          <iframe className="markdown-preview" title="Markdown preview" sandbox="" srcDoc={preview} />
        )}
      </section>
    </div>
  );
}
