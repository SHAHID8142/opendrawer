// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for image-palette: pick a picture, show its dominant colours with the share each covers, and
// hand back CSS variables, JSON or a plain hex list.
import { useEffect, useRef, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { extractPalette, paletteCss, paletteJson, paletteText, type Swatch } from './palette';
import { samplePixels } from './sample';

export default function Tool() {
  const [swatches, setSwatches] = useState<Swatch[]>([]);
  const [source, setSource] = useState('');
  const [size, setSize] = useState('');
  const [count, setCount] = useState(6);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const current = useRef<{ pixels: Uint8ClampedArray } | null>(null);

  useEffect(() => setReady(true), []);

  function render(nextCount: number) {
    const held = current.current;
    if (!held) return;
    setSwatches(extractPalette(held.pixels, nextCount));
  }

  async function load(file: File | undefined) {
    if (!file) return;
    setError('');
    setNotice('');
    try {
      const { decodeImageFile } = await import('../../lib/decode-image');
      const decoded = await decodeImageFile(file);
      if (!decoded) {
        setError('This file could not be read as an image. Try a JPEG, PNG, WebP, HEIC, TIFF, SVG or ICO.');
        return;
      }
      const sample = samplePixels(decoded.source, decoded.width, decoded.height);
      decoded.close();
      current.current = { pixels: sample.pixels };
      setSource(file.name);
      setSize(`${decoded.width}×${decoded.height} · sampled at ${sample.width}×${sample.height}`);
      setSwatches(extractPalette(sample.pixels, count));
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : 'The picture could not be read.');
    }
  }

  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(message);
    } catch {
      setNotice('Your browser blocked the clipboard; select the text and copy it.');
    }
  }

  function save(kind: 'css' | 'json') {
    const body = kind === 'css' ? paletteCss(swatches) : paletteJson(swatches, source || 'picture');
    downloadBlob(bytesToBlob(new TextEncoder().encode(body), kind === 'css' ? 'text/css' : 'application/json'), `palette.${kind}`);
    setNotice(`Saved palette.${kind}.`);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="palette-file">
            Picture
          </label>
          <input
            id="palette-file"
            className="input"
            type="file"
            accept="image/*,.svg,.ico,.tif,.tiff,.heic"
            onChange={(event) => void load(event.target.files?.[0])}
          />
          <p className="field__hint">{source ? `${source} · ${size}` : 'Nothing is uploaded: the colours are read from the bytes in this tab.'}</p>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="palette-count">
            How many colours
          </label>
          <select
            id="palette-count"
            className="select"
            value={count}
            onChange={(event) => {
              const next = Number(event.target.value);
              setCount(next);
              render(next);
            }}
          >
            {[3, 4, 5, 6, 8, 10, 12].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>

        {error ? (
          <div className="note note--danger">
            <h2>What happened</h2>
            <p>{error}</p>
          </div>
        ) : null}
      </div>

      {swatches.length > 0 ? (
        <section className="card stack" aria-labelledby="palette-result">
          <h2 className="h3" id="palette-result">
            Dominant colours
          </h2>
          <ul className="palette-strip">
            {swatches.map((swatch) => (
              <li key={swatch.hex}>
                <button
                  type="button"
                  className="palette-swatch"
                  // The colour comes from the picture, so it cannot be a class; custom properties
                  // keep the actual paint in the stylesheet.
                  ref={(node) => {
                    if (!node) return;
                    node.style.setProperty('--swatch-bg', swatch.hex);
                    node.style.setProperty('--swatch-ink', swatch.textHex);
                  }}
                  onClick={() => void copy(swatch.hex, `Copied ${swatch.hex}.`)}
                  aria-label={`Copy ${swatch.hex}, ${Math.round(swatch.share * 100)} percent of the picture`}
                >
                  <span className="palette-swatch__hex">{swatch.hex}</span>
                  <span className="palette-swatch__share">{Math.round(swatch.share * 100)}%</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="field__hint">
            Tap a swatch to copy its hex. Shares are of the sampled pixels, so a small bright detail
            may not appear at all if you ask for few colours.
          </p>
          <div className="cluster">
            <button type="button" className="btn btn--secondary" onClick={() => void copy(paletteText(swatches), 'Copied the hex list.')}>
              Copy hex list
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => void copy(paletteCss(swatches), 'Copied CSS variables.')}>
              Copy CSS variables
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => save('css')}>
              Save palette.css
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => save('json')}>
              Save palette.json
            </button>
          </div>
          <p className="status" id="palette-notice" role="status">
            {notice}
          </p>
        </section>
      ) : null}
    </div>
  );
}
