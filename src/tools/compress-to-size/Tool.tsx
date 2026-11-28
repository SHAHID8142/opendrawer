// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for compress-to-size: pick a target size, watch the ladder run, get the file or the truth.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { countPdfPages } from '../../lib/pdf';
import { compressToSize } from './engine';
import { TOTAL_STAGES, targetLabel } from './planner';

type Phase = 'idle' | 'working' | 'done' | 'error';

const PRESETS = [
  { label: '100 KB', kb: 100 },
  { label: '200 KB', kb: 200 },
  { label: '500 KB', kb: 500 },
  { label: '1 MB', kb: 1024 },
];

function savingsPercent(before: number, after: number): number {
  if (before <= 0 || after >= before) return 0;
  return Math.round(((before - after) / before) * 100);
}

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [targetKb, setTargetKb] = useState('200');
  const [phase, setPhase] = useState<Phase>('idle');
  const [stage, setStage] = useState<{ done: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{
    bytes: Uint8Array;
    before: number;
    reached: boolean;
    label: string;
    target: number;
  } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const parsedKb = Number(targetKb);
  const targetError =
    targetKb.trim() === '' || !Number.isFinite(parsedKb) || parsedKb < 1
      ? 'Enter a target of at least 1 KB.'
      : parsedKb > 200 * 1024
        ? 'Targets above 200 MB are not realistic for one tab; choose something smaller.'
        : null;
  const targetBytes = targetError === null ? Math.round(parsedKb * 1024) : null;

  async function choose(chosen: File) {
    setFile(chosen);
    setPageCount(null);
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
    if (!file || targetBytes === null) return;
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const result = await compressToSize(
        { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
        targetBytes,
        (done, label) => setStage({ done, label }),
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({
        bytes: result.outcome.bytes,
        before: result.before,
        reached: result.outcome.reached,
        label: result.outcome.label,
        target: targetBytes,
      });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The file could not be compressed.');
      setPhase('error');
    }
  }

  function save() {
    if (!out || !file) return;
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), `${base}-small.pdf`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="compress-size-input"
        accept="application/pdf,.pdf"
        label="Choose the PDF to shrink"
        hint="It stays on this device. If a rasterised stage wins, text stops being selectable."
        buttonLabel="Choose a PDF"
        disabled={!ready}
        selectedFile={file ? { name: file.name, size: file.size, detail: pageCount === null ? undefined : `${pageCount} pages` } : null}
        onClear={() => {
          setFile(null);
          setPageCount(null);
          setOut(null);
          setPhase('idle');
          setError(null);
          setStage(null);
        }}
        onFiles={(chosen) => {
          const first = chosen[0];
          if (first) void choose(first);
        }}
      />

      {file && pageCount !== null && (
        <div className="card">
          <fieldset className="fieldset" disabled={!ready || busy}>
            <legend>Target size</legend>
            <div className="field">
              <label className="field__label" htmlFor="compress-size-target">
                Aim for, in kilobytes
              </label>
              <input
                id="compress-size-target"
                className="input"
                type="number"
                inputMode="numeric"
                min="1"
                step="10"
                value={targetKb}
                aria-invalid={targetError ? 'true' : undefined}
                aria-describedby="compress-size-target-help"
                onChange={(event) => {
                  setTargetKb(event.target.value);
                  setOut(null);
                  setPhase('idle');
                }}
              />
              <p id="compress-size-target-help" className="field__hint">
                {targetError ??
                  `Trying to reach ${targetLabel(targetBytes ?? 0)} from ${formatBytes(file.size)}. The first stage is lossless; later stages rasterise pages, so text stops being selectable.`}
              </p>
              {targetError && (
                <p className="field__error" role="alert">
                  {targetError}
                </p>
              )}
            </div>
            <p className="cluster">
              {PRESETS.map((preset) => (
                <button
                  key={preset.kb}
                  type="button"
                  className="btn btn--ghost"
                  disabled={busy}
                  aria-label={`Set target to ${preset.label}`}
                  onClick={() => {
                    setTargetKb(String(preset.kb));
                    setOut(null);
                    setPhase('idle');
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </p>
          </fieldset>

          <p>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!ready || busy || targetError !== null}
              onClick={() => void run()}
            >
              {busy ? 'Compressing…' : 'Compress to the target'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !file && 'No file yet. Choose a PDF to begin.'}
        {phase === 'idle' && file && `${pageCount ?? 0} pages ready.`}
        {phase === 'working' && stage && `Stage ${stage.done} of ${TOTAL_STAGES}: ${stage.label}…`}
        {phase === 'done' &&
          out &&
          (out.reached
            ? `Hit the ${targetLabel(out.target)} target with ${out.label}: ${formatBytes(out.bytes.length)}.`
            : `Could not reach ${targetLabel(out.target)}. The smallest was ${formatBytes(out.bytes.length)} with ${out.label}.`)}
        {phase === 'error' && 'The file was not compressed. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card" aria-labelledby="compress-size-result-heading">
          <h2 id="compress-size-result-heading">Your compressed PDF</h2>
          <p className="result-summary">
            <span>
              {formatBytes(out.before)} → {formatBytes(out.bytes.length)}
            </span>
            <span>{savingsPercent(out.before, out.bytes.length)}% smaller</span>
          </p>
          <p>
            {out.reached
              ? `This fits your ${targetLabel(out.target)} target using ${out.label}.`
              : `This tool could not reach ${targetLabel(out.target)}; this is the smallest result from ${out.label}.`}
          </p>
          {out.label !== 'Lossless rebuild' && (
            <p className="note note--danger">
              Pages are now images. Text in this file can no longer be selected or searched, and it
              may look softer when printed.
            </p>
          )}
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <p className="muted">The original file on your device is untouched.</p>
        </section>
      )}
    </div>
  );
}
