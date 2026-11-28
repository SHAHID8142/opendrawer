// SPDX-License-Identifier: AGPL-3.0-or-later
// The label fieldset for bates-numbering: prefix, suffix, start, padding, size and corner,
// with a live first/last preview.

import { MAX_STAMP_MARGIN_MM, MAX_STAMP_SIZE_PT, MIN_STAMP_SIZE_PT, type TextPlacement } from '../../lib/text-stamp.ts';
import { composeBatesLabel, MAX_BATES_PREFIX } from './engine';

interface Props {
  pageCount: number;
  prefix: string;
  suffix: string;
  start: string;
  digits: string;
  sizePt: string;
  placement: TextPlacement;
  busy: boolean;
  prefixError: string | null;
  suffixError: string | null;
  startError: string | null;
  digitsError: string | null;
  sizeError: string | null;
  onPrefixChange: (value: string) => void;
  onSuffixChange: (value: string) => void;
  onStartChange: (value: string) => void;
  onDigitsChange: (value: string) => void;
  onSizeChange: (value: string) => void;
  onPlacementChange: (value: TextPlacement) => void;
}

const PLACEMENTS: { value: TextPlacement; label: string }[] = [
  { value: 'bottom-right', label: 'Bottom right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'top-right', label: 'Top right' },
  { value: 'top-left', label: 'Top left' },
];

export function BatesFields({
  pageCount,
  prefix,
  suffix,
  start,
  digits,
  sizePt,
  placement,
  busy,
  prefixError,
  suffixError,
  startError,
  digitsError,
  sizeError,
  onPrefixChange,
  onSuffixChange,
  onStartChange,
  onDigitsChange,
  onSizeChange,
  onPlacementChange,
}: Props) {
  const parsedStart = Number(start);
  const parsedDigits = Number(digits);
  const valid =
    prefixError === null && suffixError === null && startError === null && digitsError === null;
  const preview = valid
    ? composeBatesLabel(prefix, suffix, parsedStart, parsedDigits)
    : null;
  const lastPreview = valid
    ? composeBatesLabel(prefix, suffix, parsedStart + pageCount - 1, parsedDigits)
    : null;

  return (
    <fieldset className="fieldset" disabled={busy}>
      <legend>Label</legend>
      <p className="cluster">
        <span className="field">
          <label className="field__label" htmlFor="bates-prefix">
            Prefix
          </label>
          <input
            id="bates-prefix"
            className="input"
            type="text"
            placeholder="ABC-"
            value={prefix}
            aria-invalid={prefixError ? 'true' : undefined}
            onChange={(event) => onPrefixChange(event.target.value)}
          />
        </span>
        <span className="field">
          <label className="field__label" htmlFor="bates-suffix">
            Suffix
          </label>
          <input
            id="bates-suffix"
            className="input"
            type="text"
            placeholder="(optional)"
            value={suffix}
            aria-invalid={suffixError ? 'true' : undefined}
            onChange={(event) => onSuffixChange(event.target.value)}
          />
        </span>
        <span className="field">
          <label className="field__label" htmlFor="bates-start">
            Start at
          </label>
          <input
            id="bates-start"
            className="input"
            type="number"
            inputMode="numeric"
            min="1"
            value={start}
            aria-invalid={startError ? 'true' : undefined}
            onChange={(event) => onStartChange(event.target.value)}
          />
        </span>
        <span className="field">
          <label className="field__label" htmlFor="bates-digits">
            Zero-pad to
          </label>
          <input
            id="bates-digits"
            className="input"
            type="number"
            inputMode="numeric"
            min="1"
            max="9"
            value={digits}
            aria-invalid={digitsError ? 'true' : undefined}
            onChange={(event) => onDigitsChange(event.target.value)}
          />
        </span>
      </p>
      <p className="cluster">
        <span className="field">
          <label className="field__label" htmlFor="bates-size">
            Size (pt)
          </label>
          <input
            id="bates-size"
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
          <label className="field__label" htmlFor="bates-placement">
            Position
          </label>
          <select
            id="bates-placement"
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
      <p className="field__hint">
        {preview !== null && lastPreview !== null
          ? `First label: ${preview}. Last label on this document: ${lastPreview}. Prefix and suffix stay under ${MAX_BATES_PREFIX} characters, Latin only.`
          : 'Fix the fields above to see the label preview.'}
      </p>
      {prefixError && <p className="field__error" role="alert">{prefixError}</p>}
      {suffixError && <p className="field__error" role="alert">{suffixError}</p>}
      {startError && <p className="field__error" role="alert">{startError}</p>}
      {digitsError && <p className="field__error" role="alert">{digitsError}</p>}
      {sizeError && <p className="field__error" role="alert">{sizeError}</p>}
    </fieldset>
  );
}
