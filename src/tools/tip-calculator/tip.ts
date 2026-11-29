// SPDX-License-Identifier: AGPL-3.0-or-later
// tip-calculator: tip, total and per-person shares. Optional rounding is applied to the
// per-person amount, and the difference is reported instead of being hidden. Pure.

export interface TipInput {
  /** Bill before any tip. */
  bill: number;
  /** Tip as a percent of the bill. */
  tipPercent: number;
  /** How many people share the bill. */
  people: number;
  /** Round each person's share up to the nearest whole unit. */
  roundUp?: boolean;
}

export interface TipResult {
  tip: number;
  total: number;
  perPerson: number;
  /** Total actually paid after rounding, or null when rounding is off. */
  roundedTotal: number | null;
  /** Extra money added by rounding up. */
  roundingExtra: number | null;
}

export type TipOutcome = { ok: true; result: TipResult } | { ok: false; message: string };

export function splitTip(input: TipInput): TipOutcome {
  if (!Number.isFinite(input.bill) || input.bill <= 0) return { ok: false, message: 'Enter a bill above zero.' };
  if (!Number.isFinite(input.tipPercent) || input.tipPercent < 0 || input.tipPercent > 100) {
    return { ok: false, message: 'Enter a tip between 0 and 100 percent.' };
  }
  if (!Number.isInteger(input.people) || input.people < 1 || input.people > 100) {
    return { ok: false, message: 'Enter between 1 and 100 people.' };
  }

  const tip = (input.bill * input.tipPercent) / 100;
  const total = input.bill + tip;
  const exactShare = total / input.people;
  const perPerson = input.roundUp ? Math.ceil(exactShare) : Math.round(exactShare * 100) / 100;
  const roundedTotal = input.roundUp ? perPerson * input.people : null;

  return {
    ok: true,
    result: {
      tip: Math.round(tip * 100) / 100,
      total: Math.round(total * 100) / 100,
      perPerson,
      roundedTotal,
      roundingExtra: roundedTotal === null ? null : Math.round((roundedTotal - total) * 100) / 100,
    },
  };
}
