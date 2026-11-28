// SPDX-License-Identifier: AGPL-3.0-or-later
// The options fieldset for sign-pdf: placement, size or width, margin and pages.

import { MAX_STAMP_MARGIN_MM, MAX_STAMP_SIZE_PT, MIN_STAMP_SIZE_PT, type TextPlacement } from '../../lib/text-stamp.ts';
import { MAX_IMAGE_WIDTH_MM, MIN_IMAGE_WIDTH_MM } from './engine';

interface Props {
  mode: 'image' | 'name';
  pages: string;
  placement: TextPlacement;
  widthMm: string;
  sizePt: string;
  marginMm: string;
  busy: boolean;
  rangeError: string | null;
  widthError: string | null;
  sizeError: string | null;
  marginError: string | null;
  onPagesChange: (value: string) => void;
  onPlacementChange: (value: TextPlacement) => void;
  onWidthChange: (value: string) => void;
  onSizeChange: (value: string) => void;
  onMarginChange: (value: string) => void;
}

const PLACEMENTS: { value: TextPlacement; label: string }[] = [
  { value: 'bottom-right', label: 'Bottom right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'top-right', label: 'Top right' },
  { value: 'top-left', label: 'Top left' },
];

export function SignOptionsFields({
  mode,
  pages,
  placement,
  widthMm,
  sizePt,
  marginMm,
  busy,
  rangeError,
  widthError,
  sizeError,
  marginError,
  onPagesChange,
  onPlacementChange,
  onWidthChange,
  onSizeChange,
  onMarginChange,
}: Props) {
  return (
    <fieldset className="fieldset" disabled={busy}>
      <legend>Placement</legend>
      <p className="cluster">
        <span className="field">
          <label className="field__label" htmlFor="sign-placement">
            Position
          </label>
          <select
            id="sign-placement"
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
        {mode === 'image' ? (
          <span className="field">
            <label className="field__label" htmlFor="sign-width">
              Width (mm)
            </label>
            <input
              id="sign-width"
              className="input"
              type="number"
              inputMode="numeric"
              min={MIN_IMAGE_WIDTH_MM}
              max={MAX_IMAGE_WIDTH_MM}
              value={widthMm}
              aria-invalid={widthError ? 'true' : undefined}
              onChange={(event) => onWidthChange(event.target.value)}
            />
          </span>
        ) : (
          <span className="field">
            <label className="field__label" htmlFor="sign-size">
              Size (pt)
            </label>
            <input
              id="sign-size"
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
        )}
        <span className="field">
          <label className="field__label" htmlFor="sign-margin">
            Margin (mm)
          </label>
          <input
            id="sign-margin"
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
      </p>
      {widthError && <p className="field__error" role="alert">{widthError}</p>}
      {sizeError && <p className="field__error" role="alert">{sizeError}</p>}
      {marginError && <p className="field__error" role="alert">{marginError}</p>}

      <div className="field">
        <label className="field__label" htmlFor="sign-pages">
          Pages to sign
        </label>
        <input
          id="sign-pages"
          className="input"
          type="text"
          inputMode="numeric"
          placeholder="for example 5"
          value={pages}
          aria-invalid={rangeError ? 'true' : undefined}
          aria-describedby="sign-pages-help"
          onChange={(event) => onPagesChange(event.target.value)}
        />
        <p id="sign-pages-help" className="field__hint">
          {rangeError ?? 'Type the page numbers, or click page thumbnails above.'}
        </p>
        {rangeError && (
          <p className="field__error" role="alert">
            {rangeError}
          </p>
        )}
      </div>
    </fieldset>
  );
}
