// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for whiteout: draw white boxes on a rendered page. It only paints over — the warnings on
// this page are the product, so they stay in the layout where nobody can miss them.
import { FileDrop } from '../../components/FileDrop';
import { PageStage } from './PageStage';
import { useWhiteout } from './useWhiteout';

export default function Tool() {
  const whiteout = useWhiteout();
  const { file, pageCount, phase, error, out, ready, rendering, busy, areas } = whiteout;

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="note note--danger">
        <p>
          <strong>Whiteout only paints white over the page.</strong> The text and images underneath stay in the file
          and can still be copied or extracted. If the content must be destroyed, use <strong>Redact</strong> instead —
          it removes the content for real.
        </p>
      </div>

      <FileDrop
        id="whiteout-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to paint over"
        hint="It stays on this device. Whiteout covers; it never removes."
        buttonLabel="Choose a PDF"
        disabled={!ready}
        selectedFile={file ? { name: file.name, size: file.size, detail: pageCount === null ? undefined : `${pageCount} pages` } : null}
        onClear={whiteout.clear}
        onFiles={(chosen) => {
          const first = chosen[0];
          if (first) void whiteout.choose(first);
        }}
      />

      {file && pageCount !== null && (
        <div className="card">
          <PageStage whiteout={whiteout} />
          <p>
            <button type="button" className="btn btn--primary" disabled={!ready || busy || areas === 0} onClick={() => void whiteout.run()}>
              {busy ? 'Painting…' : `Paint ${areas} box${areas === 1 ? '' : 'es'} white`}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && (rendering ? 'Drawing the page…' : 'Drag a box over anything to cover.')}
        {phase === 'working' && 'Painting the boxes…'}
        {phase === 'done' &&
          out &&
          `Painted ${out.areas} box${out.areas === 1 ? '' : 'es'} on ${out.paintedPages} page${out.paintedPages === 1 ? '' : 's'}. The content underneath is still in the file.`}
        {phase === 'error' && 'The boxes were not painted. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="whiteout-result-heading">
          <h2 id="whiteout-result-heading">Your PDF with white boxes</h2>
          <p className="note note--danger">
            <strong>The covered content is still inside this file.</strong> Copy-paste, text extraction and search will
            find it. Use Redact when content must be destroyed.
          </p>
          <p className="result-summary">
            <span>
              {out.paintedPages} of {out.pages} pages painted
            </span>
            <span>{out.areas} boxes</span>
          </p>
          <p>
            <button type="button" className="btn btn--primary" onClick={whiteout.save}>
              Download the PDF
            </button>
          </p>
          <p className="muted">The boxes are permanent; the original on your device is untouched.</p>
        </section>
      )}
    </div>
  );
}
