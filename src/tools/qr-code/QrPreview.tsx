// SPDX-License-Identifier: AGPL-3.0-or-later
// The QR preview and its two downloads. One painter draws into the visible canvas and into
// a larger offscreen canvas for the PNG, so what you see is what you save.
import { useEffect, useRef } from 'react';
import { downloadBlob } from '../../lib/download';
import { canvasModules, paintModules, qrSvg, type QrStyle } from './render';
import type { LogoState } from './StylePanel';

interface Props {
  modules: boolean[][];
  size: number;
  style: QrStyle;
  logo: LogoState;
  fileName: string;
}

function useLogoImage(src: string | null): HTMLImageElement | null {
  const image = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) {
      image.current = null;
      return;
    }
    const element = new Image();
    element.onload = () => {
      image.current = element;
    };
    element.src = src;
  }, [src]);
  return image.current;
}

/** Draws the code, then the logo on its own background plate. */
function draw(canvas: HTMLCanvasElement, modules: boolean[][], size: number, style: QrStyle, logo: LogoState, image: HTMLImageElement | null): void {
  const target = Math.min(1600, Math.max(256, canvas.width));
  const total = canvasModules(size, style);
  const scale = Math.max(2, Math.floor(target / total));
  canvas.width = total * scale;
  canvas.height = total * scale;
  const context = canvas.getContext('2d');
  if (!context) return;
  paintModules(context, modules, size, style, scale);

  if (!image || !logo.src) return;
  const logoSize = canvas.width * logo.ratio;
  const centre = canvas.width / 2;
  const pad = logoSize * 0.12;
  const plate = logoSize + pad * 2;
  context.fillStyle = style.background;
  context.beginPath();
  const radius = plate * 0.14;
  if (typeof context.roundRect === 'function') context.roundRect(centre - plate / 2, centre - plate / 2, plate, plate, [radius]);
  else context.rect(centre - plate / 2, centre - plate / 2, plate, plate);
  context.fill();
  context.drawImage(image, centre - logoSize / 2, centre - logoSize / 2, logoSize, logoSize);
}

export function QrPreview({ modules, size, style, logo, fileName }: Props) {
  const preview = useRef<HTMLCanvasElement | null>(null);
  const image = useLogoImage(logo.src);

  useEffect(() => {
    if (preview.current) draw(preview.current, modules, size, style, logo, image);
  }, [modules, size, style, logo, image]);

  function downloadPng() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    draw(canvas, modules, size, style, logo, image);
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `${fileName}.png`);
    }, 'image/png');
  }

  function downloadSvg() {
    const svg = qrSvg(modules, size, style);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${fileName}.svg`);
  }

  return (
    <div className="stack">
      <div className="qr-preview">
        <canvas ref={preview} aria-label="QR code preview" role="img" />
      </div>
      <p className="cluster">
        <button type="button" className="btn btn--primary" onClick={downloadPng}>
          Download PNG (1024 px)
        </button>
        <button type="button" className="btn btn--secondary" onClick={downloadSvg}>
          Download SVG
        </button>
      </p>
      <p className="muted">
        Scan the preview with a phone before you print it. The quiet border is part of the code — keep it
        {logo.src ? ', and a logo only works while the error correction can repair the area it covers' : ''}.
      </p>
    </div>
  );
}
