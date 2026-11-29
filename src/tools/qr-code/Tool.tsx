// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for qr-code: text in, QR out, as PNG or SVG. The code is generated in this tab from
// the encoder in encode.ts; nothing is sent to an image service.
import { useEffect, useRef, useState } from 'react';
import { downloadBlob } from '../../lib/download';
import { encodeQr } from './encode';
import { QR_INK, QR_PAPER } from './ink';
import { buildMatrix } from './matrix';
import type { EcLevel } from './tables';

const LEVELS: { value: EcLevel; label: string }[] = [
  { value: 'L', label: 'L — smallest code, recovers ~7% damage' },
  { value: 'M', label: 'M — balanced (recommended)' },
  { value: 'Q', label: 'Q — recovers ~25% damage' },
  { value: 'H', label: 'H — largest code, recovers ~30% damage' },
];

export default function Tool() {
  const [text, setText] = useState('https://opendrawer.app/');
  const [level, setLevel] = useState<EcLevel>('M');
  const [scale, setScale] = useState('8');
  const [outcome, setOutcome] = useState<
    { ok: true; size: number; version: number; codewords: number[] } | { ok: false; message: string } | null
  >(null);
  const [ready, setReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => setReady(true), []);

  function generate() {
    const encoded = encodeQr(text, level);
    setOutcome(encoded.ok ? { ok: true, size: 0, version: encoded.version, codewords: encoded.codewords } : encoded);
  }

  useEffect(() => {
    if (!outcome || !outcome.ok || !canvasRef.current) return;
    const { size, modules } = buildMatrix(outcome.codewords, outcome.version, level);
    const pixels = Number(scale) || 8;
    const quiet = 4;
    const canvas = canvasRef.current;
    const side = (size + quiet * 2) * pixels;
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.fillStyle = QR_PAPER;
    context.fillRect(0, 0, side, side);
    context.fillStyle = QR_INK;
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (!modules[row]?.[col]) continue;
        context.fillRect((col + quiet) * pixels, (row + quiet) * pixels, pixels, pixels);
      }
    }
  }, [outcome, level, scale]);

  function downloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'qr-code.png');
    }, 'image/png');
  }

  function downloadSvg() {
    if (!outcome || !outcome.ok) return;
    const { size, modules } = buildMatrix(outcome.codewords, outcome.version, level);
    const quiet = 4;
    const side = size + quiet * 2;
    let path = '';
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (modules[row]?.[col]) path += `M${col + quiet} ${row + quiet}h1v1h-1z`;
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" width="512" height="512" shape-rendering="crispEdges"><rect width="${side}" height="${side}" fill="${QR_PAPER}"/><path d="${path}" fill="${QR_INK}"/></svg>`;
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'qr-code.svg');
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="qr-text">
            What should the code point to?
          </label>
          <textarea
            id="qr-text"
            className="textarea textarea--mono"
            rows={4}
            value={text}
            disabled={!ready}
            placeholder="A link, a Wi-Fi setup string, plain text…"
            onChange={(event) => {
              setText(event.target.value);
              setOutcome(null);
            }}
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="qr-level">
              Error correction
            </label>
            <select id="qr-level" className="select" value={level} disabled={!ready} onChange={(event) => setLevel(event.target.value as EcLevel)}>
              {LEVELS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="qr-scale">
              Pixels per square
            </label>
            <input
              id="qr-scale"
              className="input"
              type="number"
              min={2}
              max={32}
              value={scale}
              disabled={!ready}
              onChange={(event) => setScale(event.target.value)}
            />
          </div>
        </div>
        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || text === ''} onClick={generate}>
            Make the QR code
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {outcome === null && 'Nothing generated yet.'}
        {outcome && !outcome.ok && 'The code was not generated. The reason is below.'}
        {outcome && outcome.ok && `Generated with version ${outcome.version} at level ${level}.`}
      </p>

      {outcome && !outcome.ok && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{outcome.message}</p>
        </div>
      )}

      {outcome && outcome.ok && (
        <section className="card stack" aria-labelledby="qr-result-heading">
          <h2 id="qr-result-heading">Your QR code</h2>
          <div className="qr-preview">
            <canvas ref={canvasRef} aria-label="Generated QR code" role="img" />
          </div>
          <p className="cluster">
            <button type="button" className="btn btn--primary" onClick={downloadPng}>
              Download PNG
            </button>
            <button type="button" className="btn btn--secondary" onClick={downloadSvg}>
              Download SVG
            </button>
          </p>
          <p className="muted">
            Scan the preview with a phone before you print it. The quiet border around the squares is part of the code —
            keep it when you place the image.
          </p>
        </section>
      )}
    </div>
  );
}
