// SPDX-License-Identifier: AGPL-3.0-or-later
// The size-rule fieldset for resize-image: percentage or fit-within, with live hints.

import { describeResize, type ResizeMode } from './resize.ts';

interface Props {
  usePercent: boolean;
  percent: string;
  maxWidth: string;
  maxHeight: string;
  busy: boolean;
  /** Null while the typed values do not form a valid rule; drives the invalid state. */
  mode: ResizeMode | null;
  onRuleChange: (usePercent: boolean) => void;
  onPercentChange: (value: string) => void;
  onWidthChange: (value: string) => void;
  onHeightChange: (value: string) => void;
}

export function SizeRuleFields({
  usePercent,
  percent,
  maxWidth,
  maxHeight,
  busy,
  mode,
  onRuleChange,
  onPercentChange,
  onWidthChange,
  onHeightChange,
}: Props) {
  return (
    <fieldset className="fieldset" disabled={busy}>
      <legend>New size</legend>
      <div className="field">
        <label className="field__label" htmlFor="resize-mode">
          Rule
        </label>
        <select
          id="resize-mode"
          className="select"
          value={usePercent ? 'percent' : 'fit'}
          onChange={(event) => onRuleChange(event.target.value === 'percent')}
        >
          <option value="percent">Scale to a percentage (aspect kept)</option>
          <option value="fit">Fit within a width and height (aspect kept)</option>
        </select>
      </div>

      {usePercent ? (
        <div className="field">
          <label className="field__label" htmlFor="resize-percent">
            Percentage
          </label>
          <input
            id="resize-percent"
            className="input"
            type="number"
            inputMode="numeric"
            min="1"
            max="500"
            step="5"
            value={percent}
            aria-invalid={mode === null ? 'true' : undefined}
            aria-describedby="resize-percent-help"
            onChange={(event) => onPercentChange(event.target.value)}
          />
          <p id="resize-percent-help" className="field__hint">
            50% halves both sides. Values above 100 enlarge the image and soften the details.
          </p>
        </div>
      ) : (
        <p className="cluster">
          <span className="field">
            <label className="field__label" htmlFor="resize-width">
              Max width (px)
            </label>
            <input
              id="resize-width"
              className="input"
              type="number"
              inputMode="numeric"
              min="1"
              step="10"
              value={maxWidth}
              aria-invalid={mode === null ? 'true' : undefined}
              onChange={(event) => onWidthChange(event.target.value)}
            />
          </span>
          <span className="field">
            <label className="field__label" htmlFor="resize-height">
              Max height (px)
            </label>
            <input
              id="resize-height"
              className="input"
              type="number"
              inputMode="numeric"
              min="1"
              step="10"
              value={maxHeight}
              aria-invalid={mode === null ? 'true' : undefined}
              onChange={(event) => onHeightChange(event.target.value)}
            />
          </span>
        </p>
      )}
      {mode !== null && <p className="muted">{describeResize(mode)}. Applied to every selected image.</p>}
    </fieldset>
  );
}
