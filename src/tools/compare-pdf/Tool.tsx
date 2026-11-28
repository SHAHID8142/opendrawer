// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for compare-pdf: two PDFs in, a line diff out. Text only; layout is not compared.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { MAX_LINES, type DiffSummary, type DiffOptions } from '../../lib/diff-lines.ts';
import { comparePdfs } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [left, setLeft] = useState<File | null>(null);
  const [right, setRight] = useState<File | null>(null);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [ignoreTrailing, setIgnoreTrailing] = useState(true);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState('Reading the first file…');
  const [error, setError] = useState<string | null>(null);
  const [diff, setDiff] = useState<DiffSummary | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';
  const options: DiffOptions = { ignoreCase, ignoreTrailingWhitespace: ignoreTrailing };

  async function run() {
    if (!left || !right) return;
    setPhase('working');
    setError(null);
    setDiff(null);
    try {
      const result = await comparePdfs(
        { name: left.name, bytes: new Uint8Array(await left.arrayBuffer()) },
        { name: right.name, bytes: new Uint8Array(await right.arrayBuffer()) },
        options,
        (side, done, total) => setProgress(`Reading the ${side === 'left' ? 'first' : 'second'} file: page ${done} of ${total}.`),
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setDiff(result.diff);
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The files could not be compared.');
      setPhase('error');
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="compare-left-input"
        accept="application/pdf,.pdf"
        label="First file — the older version"
        hint="It stays on this device. Only the text layer is compared."
        buttonLabel="Choose the first PDF"
        disabled={!ready || busy}
        selectedFile={left ? { name: left.name, size: left.size } : null}
        onClear={() => {
          setLeft(null);
          setDiff(null);
          setPhase('idle');
          setError(null);
        }}
        onFiles={(chosen) => {
          const first = chosen[0];
          if (first) setLeft(first);
        }}
      />

      <FileDrop
        id="compare-right-input"
        accept="application/pdf,.pdf"
        label="Second file — the newer version"
        hint="It stays on this device."
        buttonLabel="Choose the second PDF"
        disabled={!ready || busy}
        selectedFile={right ? { name: right.name, size: right.size } : null}
        onClear={() => {
          setRight(null);
          setDiff(null);
          setPhase('idle');
          setError(null);
        }}
        onFiles={(chosen) => {
          const first = chosen[0];
          if (first) setRight(first);
        }}
      />

      {left && right && (
        <div className="card stack">
          <fieldset className="fieldset" disabled={!ready || busy}>
            <legend>Ignore</legend>
            <label className="checkbox" htmlFor="compare-case">
              <input
                id="compare-case"
                type="checkbox"
                checked={ignoreCase}
                disabled={busy}
                onChange={(event) => {
                  setIgnoreCase(event.target.checked);
                  setDiff(null);
                  setPhase('idle');
                }}
              />
              <span>Letter case (A and a match)</span>
            </label>
            <label className="checkbox" htmlFor="compare-trailing">
              <input
                id="compare-trailing"
                type="checkbox"
                checked={ignoreTrailing}
                disabled={busy}
                onChange={(event) => {
                  setIgnoreTrailing(event.target.checked);
                  setDiff(null);
                  setPhase('idle');
                }}
              />
              <span>Trailing spaces at the end of a line</span>
            </label>
          </fieldset>

          <p>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!ready || busy}
              onClick={() => void run()}
            >
              {busy ? 'Comparing…' : 'Compare the files'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && (!left || !right) && 'Choose both files to begin.'}
        {phase === 'working' && progress}
        {phase === 'done' && diff && `Compared: ${diff.added} added, ${diff.removed} removed, ${diff.unchanged} unchanged lines.`}
        {phase === 'error' && 'The files were not compared. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {phase === 'done' && diff && (
        <section className="card stack" aria-labelledby="compare-result-heading">
          <h2 id="compare-result-heading">Differences</h2>
          <p className="result-summary">
            <span>{diff.added} added</span>
            <span>{diff.removed} removed</span>
            <span>{diff.unchanged} unchanged</span>
          </p>
          <DiffRows diff={diff} />
          <p className="muted">
            Text only. Images, layout and formatting changes are not compared, and scanned pages
            have no text layer.
          </p>
        </section>
      )}
    </div>
  );
}

function DiffRows({ diff }: { diff: DiffSummary }) {
  const visible = diff.lines.filter((line) => line.kind !== 'equal').slice(0, MAX_LINES);
  return (
    <ul className="file-list" aria-label="Changed lines">
      {visible.length === 0 && <li>No text differences. The files carry the same text.</li>}
      {visible.map((line, index) => (
        <li key={index} data-tone={line.kind}>
          <span>
            {line.kind === 'added' ? '+ ' : line.kind === 'removed' ? '− ' : ''}
            {line.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
