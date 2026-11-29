// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for barcode-generator: pick a format, type the value, see the bars and download them.
import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadBlob } from '../../lib/download';
import { encodeBarcode, FORMATS, type BarcodeFormat } from './encode';
import { barcodeSvg, DEFAULT_BARCODE_STYLE, paintBarcode, supportsChecksum, svgSize, type BarcodeStyle } from './render';

const DEFAULT_VALUES: Record<BarcodeFormat, string> = {
  code128: 'OPENDRAWER-2026',
  code39: 'CODE-39',
  ean13: '590123412345',
  ean8: '9638507',
  upca: '03600029145',
  itf14: '1540014128876',
  codabar: '1234-56',
};

export default function Tool() {
  const [format, setFormat] = useState<BarcodeFormat>('code128');
  const [value, setValue] = useState(DEFAULT_VALUES.code128);
  const [checksum, setChecksum] = useState(false);
  const [style, setStyle] = useState<BarcodeStyle>(DEFAULT_BARCODE_STYLE);
  const [ready, setReady] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => setReady(true), []);

  const outcome = useMemo(() => encodeBarcode(format, value, { code39Checksum: checksum }), [format, value, checksum]);
  const info = FORMATS.find((item) => item.id === format);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !outcome.ok) return;
    const { width, height } = svgSize(outcome.barcode, style);
    element.width = width;
    element.height = height;
    const context = element.getContext('2d');
    if (context) paintBarcode(context, outcome.barcode, style);
  }, [outcome, style]);

  function downloadPng() {
    const element = canvas.current;
    if (!element) return;
    element.toBlob((blob) => {
      if (blob) downloadBlob(blob, `barcode-${format}.png`);
    }, 'image/png');
  }

  function downloadSvg() {
    if (!outcome.ok) return;
    downloadBlob(new Blob([barcodeSvg(outcome.barcode, style)], { type: 'image/svg+xml' }), `barcode-${format}.svg`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="barcode-format">
              Format
            </label>
            <select
              id="barcode-format"
              className="select"
              value={format}
              onChange={(event) => {
                const next = event.target.value as BarcodeFormat;
                setFormat(next);
                setValue(DEFAULT_VALUES[next]);
                setChecksum(false);
              }}
            >
              {FORMATS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="barcode-value">
              Value
            </label>
            <input
              id="barcode-value"
              className="input"
              value={value}
              spellCheck={false}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
        </div>
        {info && <p className="field__hint">{info.hint}</p>}
        {supportsChecksum(format) && (
          <label className="checkbox">
            <input type="checkbox" checked={checksum} onChange={(event) => setChecksum(event.target.checked)} />
            Add a modulo-43 check character
          </label>
        )}

        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="barcode-width">
              Bar width: {style.barWidth} px
            </label>
            <input
              id="barcode-width"
              className="input"
              type="range"
              min={1}
              max={6}
              value={style.barWidth}
              onChange={(event) => setStyle((current) => ({ ...current, barWidth: Number(event.target.value) }))}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="barcode-height">
              Height: {style.height} px
            </label>
            <input
              id="barcode-height"
              className="input"
              type="range"
              min={40}
              max={200}
              step={10}
              value={style.height}
              onChange={(event) => setStyle((current) => ({ ...current, height: Number(event.target.value) }))}
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="barcode-foreground">
              Bar colour
            </label>
            <input
              id="barcode-foreground"
              className="input input--colour"
              type="color"
              value={style.foreground}
              onChange={(event) => setStyle((current) => ({ ...current, foreground: event.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="barcode-background">
              Background
            </label>
            <input
              id="barcode-background"
              className="input input--colour"
              type="color"
              value={style.background}
              onChange={(event) => setStyle((current) => ({ ...current, background: event.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="barcode-margin">
              Quiet zone: {style.margin} px
            </label>
            <input
              id="barcode-margin"
              className="input"
              type="range"
              min={4}
              max={40}
              value={style.margin}
              onChange={(event) => setStyle((current) => ({ ...current, margin: Number(event.target.value) }))}
            />
          </div>
        </div>

        <label className="checkbox">
          <input type="checkbox" checked={style.showText} onChange={(event) => setStyle((current) => ({ ...current, showText: event.target.checked }))} />
          Print the value under the bars
        </label>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!outcome.ok && 'That value cannot be encoded. The reason is below.'}
        {outcome.ok && `${info?.label ?? format}: ${outcome.barcode.bars.length} bars, ${outcome.barcode.modules} modules wide${outcome.barcode.note ? `. ${outcome.barcode.note}` : '.'}`}
      </p>

      {!outcome.ok && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{outcome.message}</p>
        </div>
      )}

      {outcome.ok && (
        <section className="card stack" aria-labelledby="barcode-result-heading">
          <h2 id="barcode-result-heading">Your barcode</h2>
          <div className="qr-preview">
            <canvas ref={canvas} aria-label="Barcode preview" role="img" />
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
            Keep the blank space on both sides — the quiet zone is what lets a scanner find the first bar. Print at the
            size the label needs and test one copy with a real scanner before a print run.
          </p>
        </section>
      )}
    </div>
  );
}
