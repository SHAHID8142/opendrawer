// SPDX-License-Identifier: AGPL-3.0-or-later
// The look half of the QR generator: module shape, colours, quiet zone and an optional
// logo, with the plain warnings that keep the result scannable.
import type { QrStyle, ModuleShape } from './render';

export interface LogoState {
  /** Data URL of the uploaded image, or null. */
  src: string | null;
  /** Logo width as a fraction of the code width. */
  ratio: number;
}

const SHAPES: { id: ModuleShape; label: string }[] = [
  { id: 'square', label: 'Squares' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'dots', label: 'Dots' },
];

export function StylePanel({
  style,
  onStyle,
  logo,
  onLogo,
  warnings,
}: {
  style: QrStyle;
  onStyle: (patch: Partial<QrStyle>) => void;
  logo: LogoState;
  onLogo: (patch: Partial<LogoState>) => void;
  warnings: string[];
}) {
  return (
    <div className="stack">
      <div className="field">
        <span className="field__label">Module shape</span>
        <div className="transform-actions">
          {SHAPES.map((shape) => (
            <button
              key={shape.id}
              type="button"
              className="btn btn--secondary"
              aria-pressed={style.shape === shape.id}
              onClick={() => onStyle({ shape: shape.id })}
            >
              {shape.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label className="field__label" htmlFor="qr-foreground">
            Code colour
          </label>
          <input
            id="qr-foreground"
            className="input input--colour"
            type="color"
            value={style.foreground}
            onChange={(event) => onStyle({ foreground: event.target.value })}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="qr-background">
            Background
          </label>
          <input
            id="qr-background"
            className="input input--colour"
            type="color"
            value={style.background}
            onChange={(event) => onStyle({ background: event.target.value })}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="qr-margin">
            Quiet zone (modules)
          </label>
          <input
            id="qr-margin"
            className="input"
            type="number"
            min={0}
            max={12}
            value={style.margin}
            onChange={(event) => onStyle({ margin: Math.max(0, Math.min(12, Number(event.target.value) || 0)) })}
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label className="field__label" htmlFor="qr-logo">
            Logo in the middle (optional)
          </label>
          <input
            id="qr-logo"
            className="input"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => onLogo({ src: typeof reader.result === 'string' ? reader.result : null });
              reader.readAsDataURL(file);
            }}
          />
          {logo.src && (
            <p className="cluster">
              <button type="button" className="btn btn--secondary" onClick={() => onLogo({ src: null })}>
                Remove logo
              </button>
            </p>
          )}
        </div>
        <div className="field">
          <label className="field__label" htmlFor="qr-logo-ratio">
            Logo size: {Math.round(logo.ratio * 100)}% of the code
          </label>
          <input
            id="qr-logo-ratio"
            className="input"
            type="range"
            min={5}
            max={30}
            step={1}
            value={Math.round(logo.ratio * 100)}
            onChange={(event) => onLogo({ ratio: Number(event.target.value) / 100 })}
          />
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="note">
          <h2>Before you print this</h2>
          <ul>
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
