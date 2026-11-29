// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for scan-to-pdf: photos of pages, cleaned (grayscale, contrast, rotation) into one PDF.
import { useEffect, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { decodeImageFile } from '../../lib/decode-image';
import { byteLimitMessage } from '../../lib/image-format';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { buildScanPdf, MAX_SCAN_IMAGES, MIN_CONTRAST, MAX_CONTRAST } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';

export default function Tool() {
  const [files, setFiles] = useState<File[]>([]);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [grayscale, setGrayscale] = useState(true);
  const [contrast, setContrast] = useState('1.2');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; pages: number } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';

  const parsedContrast = Number(contrast);
  const contrastError =
    !Number.isFinite(parsedContrast) || parsedContrast < MIN_CONTRAST || parsedContrast > MAX_CONTRAST
      ? `Contrast must be ${MIN_CONTRAST}–${MAX_CONTRAST}.`
      : null;

  async function choose(selected: File[]) {
    setOut(null);
    setPhase('idle');
    setError(null);
    const valid: File[] = [];
    const rejected: string[] = [];
    for (const file of selected.slice(0, MAX_SCAN_IMAGES)) {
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
    if (rejected.length > 0) setError(rejected.join(' '));
  }

  async function run() {
    if (files.length === 0) return;
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const images = await Promise.all(
        files.map(async (file) => ({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) })),
      );
      const result = await buildScanPdf(
        images,
        { rotation, grayscale, contrast: parsedContrast },
        (done, total) => setProgress(`Cleaning photo ${done} of ${total}…`),
      );
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, pages: result.pages });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The PDF could not be built.');
      setPhase('error');
    }
  }

  function save() {
    if (!out) return;
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), 'scan.pdf');
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <FileDrop
        id="scan-input"
        accept="image/*,.svg,.ico,.tif,.tiff"
        multiple
        label="Photos of pages, in reading order"
        hint="It stays on this device. Cleanup is grayscale, contrast and rotation only — no deskew or perspective fix."
        buttonLabel="Choose photos"
        working={busy}
        disabled={!ready || busy}
        previewFiles={files}
        onFiles={(chosen) => void choose(chosen)}
        onClear={() => {
          setFiles([]);
          setOut(null);
          setPhase('idle');
          setError(null);
        }}
      />

      {files.length > 0 && (
        <div className="card stack">
          <fieldset className="fieldset" disabled={!ready || busy}>
            <legend>Cleanup</legend>
            <p className="cluster">
              <span className="field">
                <label className="field__label" htmlFor="scan-rotation">
                  Rotate
                </label>
                <select
                  id="scan-rotation"
                  className="select"
                  value={rotation}
                  onChange={(event) => {
                    setRotation(Number(event.target.value) as 0 | 90 | 180 | 270);
                    setOut(null);
                    setPhase('idle');
                  }}
                >
                  <option value="0">Keep orientation</option>
                  <option value="90">90° clockwise</option>
                  <option value="180">180°</option>
                  <option value="270">270° clockwise</option>
                </select>
              </span>
              <span className="field">
                <label className="field__label" htmlFor="scan-contrast">
                  Contrast ({MIN_CONTRAST}–{MAX_CONTRAST})
                </label>
                <input
                  id="scan-contrast"
                  className="input"
                  type="number"
                  inputMode="decimal"
                  min={MIN_CONTRAST}
                  max={MAX_CONTRAST}
                  step="0.1"
                  value={contrast}
                  aria-invalid={contrastError ? 'true' : undefined}
                  onChange={(event) => {
                    setContrast(event.target.value);
                    setOut(null);
                    setPhase('idle');
                  }}
                />
              </span>
              <label className="checkbox" htmlFor="scan-grayscale">
                <input
                  id="scan-grayscale"
                  type="checkbox"
                  checked={grayscale}
                  disabled={busy}
                  onChange={(event) => {
                    setGrayscale(event.target.checked);
                    setOut(null);
                    setPhase('idle');
                  }}
                />
                <span>Grayscale (reads like paper)</span>
              </label>
            </p>
            {contrastError && <p className="field__error" role="alert">{contrastError}</p>}
          </fieldset>

          <p className="muted">{files.length} photo{files.length === 1 ? '' : 's'} will become {files.length === 1 ? 'one page' : `${files.length} pages`}, each matching its photo's size.</p>

          <p>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!ready || busy || files.length === 0 || contrastError !== null}
              onClick={() => void run()}
            >
              {busy ? progress || 'Cleaning…' : 'Build the PDF'}
            </button>
          </p>
        </div>
      )}

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && files.length === 0 && 'No photos yet. Choose one or several.'}
        {phase === 'working' && progress}
        {phase === 'done' && out && `Built a ${out.pages}-page PDF from your photos.`}
        {phase === 'error' && 'The PDF was not built. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="scan-result-heading">
          <h2 id="scan-result-heading">Your scanned PDF</h2>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the PDF
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename="scan.pdf" />
          <p className="muted">
            Pages are images, so their text is not selectable. Run the OCR tool on the result to
            get the words out.
          </p>
        </section>
      )}
    </div>
  );
}
