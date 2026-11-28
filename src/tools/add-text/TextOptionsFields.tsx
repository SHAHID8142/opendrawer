// SPDX-License-Identifier: AGPL-3.0-or-later
// The text fieldset for add-text: the line, its size, margin and preset position.

import {
  MAX_STAMP_MARGIN_MM,
  MAX_STAMP_SIZE_PT,
  MIN_STAMP_SIZE_PT,
  type TextPlacement,
} from '../../lib/text-stamp.ts';
import { MAX_TEXT_LENGTH } from './engine';

interface Props {
  text: string;
  sizePt: string;
  marginMm: string;
  placement: TextPlacement;
  busy: boolean;
  textError: string | null;
  sizeError: string | null;
  marginError: string | null;
  onTextChange: (value: string) => void;
  onSizeChange: (value: string) => void;
  onMarginChange: (value: string) => void;
  onPlacementChange: (value: TextPlacement) => void;
}

const PLACEMENTS: { value: TextPlacement; label: string }[] = [
  { value: 'top-left', label: 'Top left' },
  { value: 'top-right', label: 'Top right' },
  { value: 'centre', label: 'Centre' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'bottom-right', label: 'Bottom right' },
];

export function TextOptionsFields({
  text,
  sizePt,
  marginMm,
  placement,
  busy,
  textError,
  sizeError,
  marginError,
  onTextChange,
  onSizeChange,
  onMarginChange,
  onPlacementChange,
}: Props) {
  return (
    <fieldset className="fieldset" disabled={busy}>
      <legend>Text</legend>
      <div className="field">
        <label className="field__label" htmlFor="add-text-line">
          Text to place
        </label>
        <input
          id="add-text-line"
          className="input"
          type="text"
          value={text}
          maxLength={MAX_TEXT_LENGTH}
          aria-invalid={textError ? 'true' : undefined}
          aria-describedby="add-text-line-help"
          onChange={(event) => onTextChange(event.target.value)}
        />
        <p id="add-text-line-help" className="field__hint">
          {textError ?? 'Latin letters only; the built-in font has no other scripts yet.'}
        </p>
      </div>
      <p className="cluster">
        <span className="field">
          <label className="field__label" htmlFor="add-text-size">
            Size (pt)
          </label>
          <input
            id="add-text-size"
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
          <label className="field__label" htmlFor="add-text-margin">
            Margin (mm)
          </label>
          <input
            id="add-text-margin"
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
          <label className="field__label" htmlFor="add-text-placement">
            Position
          </label>
          <select
            id="add-text-placement"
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
