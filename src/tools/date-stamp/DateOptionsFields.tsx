// SPDX-License-Identifier: AGPL-3.0-or-later
// The date fieldset for date-stamp: the calendar date, its style, size and corner.

import { MAX_STAMP_SIZE_PT, MIN_STAMP_SIZE_PT, type TextPlacement } from '../../lib/text-stamp.ts';
import type { DateStyle } from './engine';

interface Props {
  date: string;
  style: DateStyle;
  sizePt: string;
  placement: TextPlacement;
  busy: boolean;
  dateError: string | null;
  sizeError: string | null;
  onDateChange: (value: string) => void;
  onStyleChange: (value: DateStyle) => void;
  onSizeChange: (value: string) => void;
  onPlacementChange: (value: TextPlacement) => void;
}

const PLACEMENTS: { value: TextPlacement; label: string }[] = [
  { value: 'top-right', label: 'Top right' },
  { value: 'top-left', label: 'Top left' },
  { value: 'bottom-right', label: 'Bottom right' },
  { value: 'bottom-left', label: 'Bottom left' },
];

export function DateOptionsFields({
  date,
  style,
  sizePt,
  placement,
  busy,
  dateError,
  sizeError,
  onDateChange,
  onStyleChange,
  onSizeChange,
  onPlacementChange,
}: Props) {
  return (
    <fieldset className="fieldset" disabled={busy}>
      <legend>Date</legend>
      <p className="cluster">
        <span className="field">
          <label className="field__label" htmlFor="date-stamp-day">
            Date
          </label>
          <input
            id="date-stamp-day"
            className="input"
            type="date"
            value={date}
            aria-invalid={dateError ? 'true' : undefined}
            onChange={(event) => onDateChange(event.target.value)}
          />
        </span>
        <span className="field">
          <label className="field__label" htmlFor="date-stamp-style">
            Style
          </label>
          <select
            id="date-stamp-style"
            className="select"
            value={style}
            onChange={(event) => onStyleChange(event.target.value as DateStyle)}
          >
            <option value="iso">2026-11-29</option>
            <option value="slash">29/11/2026</option>
            <option value="long">29 Nov 2026</option>
          </select>
        </span>
        <span className="field">
          <label className="field__label" htmlFor="date-stamp-size">
            Size (pt)
          </label>
          <input
            id="date-stamp-size"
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
          <label className="field__label" htmlFor="date-stamp-placement">
            Position
          </label>
          <select
            id="date-stamp-placement"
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
      {dateError && <p className="field__error" role="alert">{dateError}</p>}
      {sizeError && <p className="field__error" role="alert">{sizeError}</p>}
    </fieldset>
  );
}
