// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for image-watermark: a live preview, then a PNG or JPEG download.
import { useEffect, useRef, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
// Loaded on first use: the decoder pulls in HEIC, TIFF, ICO and SVG readers that a visitor who
// only wants to see the page should not pay for.
const decodeImageFile = async (file: File) => (await import('../../lib/decode-image')).decodeImageFile(file);
import type { DecodedImage } from '../../lib/decode-image';
import { ANCHORS, validateWatermark, type Anchor, type WatermarkSettings } from './engine';
import { paintWatermark } from './paint';

type Output = 'png' | 'jpeg';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [text, setText] = useState('SAMPLE');
  const [opacity, setOpacity] = useState(0.55);
  const [scale, setScale] = useState(0.5);
  const [anchor, setAnchor] = useState<Anchor>('bottom-right');
  const [tiled, setTiled] = useState(false);
  const [output, setOutput] = useState<Output>('png');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const previewRef = useRef<HTMLDivElement | null>(null);

  const settings: WatermarkSettings = { text, opacity, scale, anchor, tiled, margin: 0.05 };

  useEffect(() => setReady(true), []);

  useEffect(() => {
    let cancelled = false;
    async function draw() {
      if (!file || !size || !previewRef.current) return;
      const decoded: DecodedImage | null = await decodeImageFile(file);
      if (!decoded || cancelled) return;
      // Preview at a readable size; the download keeps the full resolution.
      const maxSide = 640;
      const factor = Math.min(1, maxSide / Math.max(size.width, size.height));
      const canvas = paintWatermark({
        image: decoded.source,
        width: Math.max(1, Math.round(size.width * factor)),
        height: Math.max(1, Math.round(size.height * factor)),
        settings,
        flatten: output === 'jpeg',
      });
      decoded.close();
      if (!canvas || cancelled || !previewRef.current) return;
      previewRef.current.replaceChildren(canvas);
    }
    void draw();
    return () => {
      cancelled = true;
    };
    // `settings` is rebuilt every render, so the individual fields are the real dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, size, text, opacity, scale, anchor, tiled, output]);

  async function load(chosen: File) {
    setError('');
    const decoded: DecodedImage | null = await decodeImageFile(chosen);
    if (!decoded) {
      setError('That file could not be read as an image. Try PNG, JPEG, WebP or AVIF.');
      return;
    }
    setSize({ width: decoded.width, height: decoded.height });
    decoded.close();
    setFile(chosen);
  }

  async function save() {
    if (!file || !size) return;
    const invalid = validateWatermark(settings);
    if (invalid) {
      setError(invalid.message);
      return;
    }
    setError('');
    const decoded: DecodedImage | null = await decodeImageFile(file);
    if (!decoded) {
      setError('The image could not be read again. Reload the page and try once more.');
      return;
    }
    const canvas = paintWatermark({ image: decoded.source, width: size.width, height: size.height, settings, flatten: output === 'jpeg' });
    decoded.close();
    if (!canvas) {
      setError('This browser did not provide a drawing surface.');
      return;
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((value) => resolve(value), output === 'png' ? 'image/png' : 'image/jpeg', 0.92));
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) {
      setError('The picture could not be encoded. Try PNG.');
      return;
    }
    downloadBlob(blob, `${(file.name.replace(/\.[^.]+$/, '') || 'image')}-watermarked.${output === 'png' ? 'png' : 'jpg'}`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="watermark-file">Picture</label>
          <input
            id="watermark-file"
            className="input"
            type="file"
            accept="image/*,.svg,.ico,.tif,.tiff"
            disabled={!ready}
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              if (chosen) void load(chosen);
              else {
                setFile(null);
                setSize(null);
                setError('');
              }
            }}
          />
          {file && size && <p className="field__hint">{file.name} · {size.width}×{size.height}</p>}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="watermark-text">Mark text</label>
          <input id="watermark-text" className="input" value={text} maxLength={80} onChange={(event) => setText(event.target.value)} />
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="watermark-opacity">Opacity: {Math.round(opacity * 100)}%</label>
            <input
              id="watermark-opacity"
              type="range"
              min={5}
              max={100}
              value={Math.round(opacity * 100)}
              onChange={(event) => setOpacity(Number(event.target.value) / 100)}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="watermark-scale">Size: {Math.round(scale * 100)}%</label>
            <input
              id="watermark-scale"
              type="range"
              min={10}
              max={100}
              value={Math.round(scale * 100)}
              onChange={(event) => setScale(Number(event.target.value) / 100)}
            />
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="watermark-anchor">Position</label>
          <select
            id="watermark-anchor"
            className="select"
            value={tiled ? 'tile' : anchor}
            onChange={(event) => {
              if (event.target.value === 'tile') {
                setTiled(true);
                return;
              }
              setTiled(false);
              setAnchor(event.target.value as Anchor);
            }}
          >
            {ANCHORS.map((value) => (
              <option key={value} value={value}>{value.replace('-', ' ')}</option>
            ))}
            <option value="tile">Tiled across the picture</option>
          </select>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="watermark-output">Output</label>
          <select id="watermark-output" className="select" value={output} onChange={(event) => setOutput(event.target.value as Output)}>
            <option value="png">PNG (lossless)</option>
            <option value="jpeg">JPEG (smaller, no transparency)</option>
          </select>
        </div>

        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!file || !ready} onClick={() => void save()}>
            Download the watermarked picture
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!file && 'No picture yet. Choose one to see the preview.'}
        {file && !error && 'Preview updated. The download keeps the full resolution.'}
        {error && 'The watermark was not applied. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      <section className="card stack" aria-labelledby="watermark-preview">
        <h2 id="watermark-preview">Preview</h2>
        <div className="qr-preview" ref={previewRef} />
        <p className="muted">
          The preview is scaled down for speed; the download uses the original pixels. A watermark drawn by this page is a
          visible label, not protection: anyone can crop or paint over it.
        </p>
      </section>
    </div>
  );
}
