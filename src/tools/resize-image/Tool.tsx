// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for resize-image: one size rule applied to one image or a whole batch.
import { useEffect, useRef, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { decodeImageFile } from '../../lib/decode-image';
import { byteLimitMessage } from '../../lib/image-format';
import { zipStore } from '../../lib/zip';
import { ResultList } from './ResultList';
import { resizeImage } from './engine';
import {
  describeResize,
  resizeFileName,
  uniqueResizeName,
  type ResizeFormat,
  type ResizeMode,
} from './resize.ts';
import type { Failure, ResizedFile } from './types';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [files, setFiles] = useState<File[]>([]);
  const [usePercent, setUsePercent] = useState(true);
  const [percent, setPercent] = useState('50');
  const [maxWidth, setMaxWidth] = useState('1280');
  const [maxHeight, setMaxHeight] = useState('1280');
  const [format, setFormat] = useState<ResizeFormat>('png');
  const [phase, setPhase] = useState<Phase>('idle');
  const [results, setResults] = useState<ResizedFile[]>([]);
  const [failures, setFailures] = useState<Failure[]>([]);
  const [zip, setZip] = useState<Blob | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const previewRef = useRef('');

  useEffect(() => {
    setReady(true);
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  const busy = phase === 'working';
  const parsedPercent = Number(percent);
  const parsedWidth = Number(maxWidth);
  const parsedHeight = Number(maxHeight);
  const mode: ResizeMode | null = usePercent
    ? Number.isFinite(parsedPercent) && parsedPercent >= 1 && parsedPercent <= 500
      ? { kind: 'percent', percent: Math.round(parsedPercent) }
      : null
    : Number.isFinite(parsedWidth) && parsedWidth >= 1 && Number.isFinite(parsedHeight) && parsedHeight >= 1
      ? { kind: 'fit', maxWidth: Math.round(parsedWidth), maxHeight: Math.round(parsedHeight) }
      : null;

  function clearResults() {
    setResults([]);
    setFailures([]);
    setZip(null);
    setProgress({ done: 0, total: 0 });
    setError(null);
    setPhase('idle');
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = '';
      setPreviewUrl('');
    }
  }

  async function choose(selected: File[]) {
    clearResults();
    const valid: File[] = [];
    const rejected: string[] = [];
    for (const file of selected) {
      const tooBig = byteLimitMessage(file.size);
      if (tooBig !== null) {
        rejected.push(`${file.name}: ${tooBig}`);
        continue;
      }
      const decoded = await decodeImageFile(file);
      if (!decoded) {
        rejected.push(`${file.name}: not an image this browser can read.`);
        continue;
      }
      decoded.close();
      valid.push(file);
    }
    setFiles(valid);
    if (rejected.length > 0) {
      setError(rejected.join(' '));
      if (valid.length === 0) setPhase('error');
    }
  }

  async function resizeAll() {
    if (files.length === 0 || mode === null) return;
    clearResults();
    setPhase('working');
    setProgress({ done: 0, total: files.length });
    const used = new Set<string>();
    const resized: ResizedFile[] = [];
    const failed: Failure[] = [];

    for (const [index, file] of files.entries()) {
      const outcome = await resizeImage(file, mode, format);
      if (outcome.ok) {
        resized.push({
          name: uniqueResizeName(resizeFileName(file.name, format), used),
          sourceName: file.name,
          blob: outcome.outcome.blob,
          width: outcome.outcome.width,
          height: outcome.outcome.height,
        });
      } else {
        failed.push({ name: file.name, message: outcome.message });
      }
      setProgress({ done: index + 1, total: files.length });
    }

    setResults(resized);
    setFailures(failed);
    if (resized.length === 0) {
      setError(failed[0]?.message ?? 'No image could be resized.');
      setPhase('error');
      return;
    }

    const first = resized[0];
    if (first) {
      const url = URL.createObjectURL(first.blob);
      previewRef.current = url;
      setPreviewUrl(url);
    }
    const bytes = await Promise.all(
      resized.map(async (entry) => ({ name: entry.name, bytes: new Uint8Array(await entry.blob.arrayBuffer()) })),
    );
    setZip(zipStore(bytes));
    setPhase('done');
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <FileDrop
          id="resize-input"
          accept="image/*"
          multiple
          label="Images to resize"
          hint="Select one or several images up to 25 MB each. The same size rule is applied to every file."
          buttonLabel="Choose images"
          working={busy}
          disabled={!ready || busy}
          selectedFile={files.length === 1 && files[0] ? { name: files[0].name, size: files[0].size } : null}
          previewFiles={files}
          onFiles={(selected) => void choose(selected)}
          onClear={() => {
            setFiles([]);
            clearResults();
          }}
        />

        {files.length > 0 && (
          <p className="muted">{files.length} image{files.length === 1 ? '' : 's'} selected</p>
        )}

        <fieldset className="fieldset" disabled={busy}>
          <legend>New size</legend>
          <div className="field">
            <label className="field__label" htmlFor="resize-mode">
              Rule
            </label>
            <select
              id="resize-mode"
              className="select"
              value={usePercent ? 'percent' : 'fit'}
              onChange={(event) => {
                setUsePercent(event.target.value === 'percent');
                clearResults();
              }}
            >
              <option value="percent">Scale to a percentage (aspect kept)</option>
              <option value="fit">Fit within a width and height (aspect kept)</option>
            </select>
          </div>

          {usePercent ? (
            <div className="field">
              <label className="field__label" htmlFor="resize-percent">
                Percentage
              </label>
              <input
                id="resize-percent"
                className="input"
                type="number"
                inputMode="numeric"
                min="1"
                max="500"
                step="5"
                value={percent}
                aria-invalid={mode === null ? 'true' : undefined}
                aria-describedby="resize-percent-help"
                onChange={(event) => {
                  setPercent(event.target.value);
                  clearResults();
                }}
              />
              <p id="resize-percent-help" className="field__hint">
                50% halves both sides. Values above 100 enlarge the image and soften the details.
              </p>
            </div>
          ) : (
            <p className="cluster">
              <span className="field">
                <label className="field__label" htmlFor="resize-width">
                  Max width (px)
                </label>
                <input
                  id="resize-width"
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="10"
                  value={maxWidth}
                  aria-invalid={mode === null ? 'true' : undefined}
                  onChange={(event) => {
                    setMaxWidth(event.target.value);
                    clearResults();
                  }}
                />
              </span>
              <span className="field">
                <label className="field__label" htmlFor="resize-height">
                  Max height (px)
                </label>
                <input
                  id="resize-height"
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="10"
                  value={maxHeight}
                  aria-invalid={mode === null ? 'true' : undefined}
                  onChange={(event) => {
                    setMaxHeight(event.target.value);
                    clearResults();
                  }}
                />
              </span>
            </p>
          )}
          {mode !== null && <p className="muted">{describeResize(mode)}. Applied to every selected image.</p>}
        </fieldset>

        <div className="field">
          <label className="field__label" htmlFor="resize-format">
            Output format
          </label>
          <select
            id="resize-format"
            className="select"
            value={format}
            disabled={busy}
            onChange={(event) => {
              setFormat(event.target.value as ResizeFormat);
              clearResults();
            }}
          >
            <option value="png">PNG (lossless)</option>
            <option value="jpeg">JPEG</option>
            <option value="webp">WebP</option>
          </select>
        </div>

        <p>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!ready || busy || files.length === 0 || mode === null}
            onClick={() => void resizeAll()}
          >
            {busy ? `Resizing ${progress.done + 1} of ${progress.total}…` : 'Resize the images'}
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {phase === 'error'
          ? 'Nothing was produced. The reason is below.'
          : files.length === 0
            ? 'No images yet. Choose one or several.'
            : busy
              ? `Resizing ${progress.done} of ${progress.total}. Nothing is uploaded.`
              : phase === 'done'
                ? `${results.length} of ${files.length} resized.`
                : 'Ready to apply.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {results.length > 0 && phase === 'done' && (
        <ResultList results={results} failures={failures} zip={zip} previewUrl={previewUrl} />
      )}
    </div>
  );
}
