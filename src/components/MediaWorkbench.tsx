// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared media workbench: the file field, progress, status and download that every media
// tool needs, with the tool's own controls passed in. Keeps four tools from four copies.
import { useEffect, useState, type ReactNode } from 'react';
import { bytesToBlob } from '../lib/blob';
import { downloadBlob } from '../lib/download';
import { CORE_BYTES, formatBytes, MAX_MEDIA_BYTES, type ProgressReport } from '../lib/media';

export interface MediaOutput {
  bytes: Uint8Array;
  name: string;
  mime: string;
}

export type MediaJob = (file: File, onProgress: (report: ProgressReport) => void) => Promise<MediaOutput | { message: string }>;

interface Props {
  accept: string;
  /** Wording for the file field label. */
  label: string;
  /** What the primary button says while idle. */
  runLabel: (file: File | null) => string;
  run: MediaJob;
  controls: (state: { file: File | null; busy: boolean }) => ReactNode;
  /** Shown under the result: what the user should check before using it. */
  resultNote: string;
}

export function MediaWorkbench({ accept, label, runLabel, run, controls, resultNote }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [ratio, setRatio] = useState<number | null>(null);
  const [phaseLabel, setPhaseLabel] = useState('');
  const [out, setOut] = useState<MediaOutput | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  function reset() {
    setFile(null);
    setOut(null);
    setError('');
    setPhase('idle');
    setRatio(null);
  }

  async function start() {
    if (!file) return;
    setPhase('working');
    setError('');
    setOut(null);
    setRatio(null);
    let result: MediaOutput | { message: string };
    try {
      result = await run(file, (report) => {
        setRatio(report.ratio);
        setPhaseLabel(
          report.phase === 'loading'
            ? 'Downloading the media engine (about 31 MB, once per visit)…'
            : report.phase === 'reading'
              ? 'Packaging the result…'
              : 'Converting…',
        );
      });
    } catch (cause) {
      result = { message: cause instanceof Error ? cause.message : 'The conversion stopped unexpectedly.' };
    }
    if ('message' in result) {
      setError(result.message);
      setPhase('error');
      return;
    }
    setOut(result);
    setPhase('done');
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="note">
        <p>
          The media engine is <strong>{formatBytes(CORE_BYTES)}</strong> and downloads the first time you convert, then
          stays in this tab. Files are processed on this device; the limit is {formatBytes(MAX_MEDIA_BYTES)}.
        </p>
      </div>

      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="media-file">
            {label}
          </label>
          <input
            id="media-file"
            className="input"
            type="file"
            accept={accept}
            disabled={!ready || busy}
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              if (!chosen) return;
              setFile(chosen);
              setOut(null);
              setError('');
              setPhase('idle');
            }}
          />
          {file && (
            <p className="field__hint">
              {file.name} · {formatBytes(file.size)}
            </p>
          )}
        </div>

        {controls({ file, busy })}

        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || busy || !file} onClick={() => void start()}>
            {busy ? 'Working…' : runLabel(file)}
          </button>
          <button type="button" className="btn btn--secondary" disabled={busy || !file} onClick={reset}>
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose one to begin.'}
        {phase === 'idle' && file && 'Ready when you are.'}
        {phase === 'working' && `${phaseLabel}${ratio === null ? '' : ` ${Math.round(ratio * 100)}%`}`}
        {phase === 'done' && out && `Finished: ${out.name}.`}
        {phase === 'error' && 'The file was not converted. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="media-result-heading">
          <h2 id="media-result-heading">Your file</h2>
          <p>
            <button type="button" className="btn btn--primary" onClick={() => downloadBlob(bytesToBlob(out.bytes, out.mime), out.name)}>
              Download {out.name}
            </button>
          </p>
          <p className="muted">
            {formatBytes(out.bytes.length)}. {resultNote}
          </p>
        </section>
      )}
    </div>
  );
}
