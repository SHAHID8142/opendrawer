// SPDX-License-Identifier: AGPL-3.0-or-later
// The word fieldset for stamp-pdf: preset chips or a custom word, with size and corner.

import { MAX_STAMP_MARGIN_MM, MAX_STAMP_SIZE_PT, MIN_STAMP_SIZE_PT, type TextPlacement } from '../../lib/text-stamp.ts';
import { STAMP_PRESETS } from './engine';

interface Props {
  word: string;
  sizePt: string;
  marginMm: string;
  placement: TextPlacement;
  busy: boolean;
  wordError: string | null;
  sizeError: string | null;
  marginError: string | null;
  onWordChange: (value: string) => void;
  onSizeChange: (value: string) => void;
  onMarginChange: (value: string) => void;
  onPlacementChange: (value: TextPlacement) => void;
}

const PLACEMENTS: { value: TextPlacement; label: string }[] = [
  { value: 'centre', label: 'Centre' },
  { value: 'top-right', label: 'Top right' },
  { value: 'top-left', label: 'Top left' },
  { value: 'bottom-right', label: 'Bottom right' },
  { value: 'bottom-left', label: 'Bottom left' },
];

export function StampWordFields({
  word,
  sizePt,
  marginMm,
  placement,
  busy,
  wordError,
  sizeError,
  marginError,
  onWordChange,
  onSizeChange,
  onMarginChange,
  onPlacementChange,
}: Props) {
  return (
    <fieldset className="fieldset" disabled={busy}>
      <legend>Word</legend>
      <p className="cluster">
        {STAMP_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className="btn btn--ghost"
            aria-pressed={word === preset}
            onClick={() => onWordChange(preset)}
          >
            {preset}
          </button>
        ))}
      </p>
      <div className="field">
        <label className="field__label" htmlFor="stamp-word">
          Or type your own word
        </label>
        <input
          id="stamp-word"
          className="input"
          type="text"
          value={word}
          aria-invalid={wordError ? 'true' : undefined}
          aria-describedby="stamp-word-help"
          onChange={(event) => onWordChange(event.target.value)}
        />
        <p id="stamp-word-help" className="field__hint">
          {wordError ?? 'Latin letters only. A short, loud word reads best.'}
        </p>
      </div>
      <p className="cluster">
        <span className="field">
          <label className="field__label" htmlFor="stamp-size">
            Size (pt)
          </label>
          <input
            id="stamp-size"
            className="input"
            type="number"
            inputMode="numeric"
            min={MIN_STAMP_SIZE_PT}
            max={MAX_STAMP_SIZE_PT}
            value={sizePt}
            aria-invalid={sizeError ? 'true' : undefined}
            onChange={(event) => onSizeChange(event.target.value)}
          />
        </span>
        <span className="field">
          <label className="field__label" htmlFor="stamp-margin">
            Margin (mm)
          </label>
          <input
            id="stamp-margin"
            className="input"
            type="number"
            inputMode="numeric"
            min="0"
            max={MAX_STAMP_MARGIN_MM}
            value={marginMm}
            aria-invalid={marginError ? 'true' : undefined}
            onChange={(event) => onMarginChange(event.target.value)}
          />
        </span>
        <span className="field">
          <label className="field__label" htmlFor="stamp-placement">
            Position
          </label>
          <select
            id="stamp-placement"
            className="select"
            value={placement}
            onChange={(event) => onPlacementChange(event.target.value as TextPlacement)}
          >
            {PLACEMENTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </span>
      </p>
      {sizeError && <p className="field__error" role="alert">{sizeError}</p>}
      {marginError && <p className="field__error" role="alert">{marginError}</p>}
    </fieldset>
  );
}
