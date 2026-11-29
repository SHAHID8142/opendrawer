// SPDX-License-Identifier: AGPL-3.0-or-later
// loan-calculator: repayment maths for a fixed-rate loan. Pure, so the zero-interest case
// and the rounding of the final payment are unit-tested.

export interface LoanInput {
  /** Amount borrowed, in whole currency units. */
  principal: number;
  /** Nominal annual interest rate in percent, e.g. 6.5. */
  annualRate: number;
  /** Term in months. */
  months: number;
}

export interface LoanSummary {
  monthlyPayment: number;
  totalPaid: number;
  totalInterest: number;
  months: number;
  /** Yearly rows: 12 payments each, last year shorter. */
  years: { year: number; paid: number; interest: number; balance: number }[];
}

export type LoanOutcome = { ok: true; summary: LoanSummary } | { ok: false; message: string };

const MAX_MONTHS = 12 * 50;

export function monthlyPayment(principal: number, annualRate: number, months: number): number {
  const rate = annualRate / 100 / 12;
  if (rate === 0) return principal / months;
  return (principal * rate) / (1 - Math.pow(1 + rate, -months));
}

export function summariseLoan(input: LoanInput): LoanOutcome {
  if (!Number.isFinite(input.principal) || input.principal <= 0) {
    return { ok: false, message: 'Enter an amount above zero.' };
  }
  if (!Number.isFinite(input.annualRate) || input.annualRate < 0 || input.annualRate > 100) {
    return { ok: false, message: 'Enter an interest rate between 0 and 100 percent.' };
  }
  if (!Number.isInteger(input.months) || input.months < 1 || input.months > MAX_MONTHS) {
    return { ok: false, message: `Enter a term from 1 to ${MAX_MONTHS} months (50 years).` };
  }

  const payment = monthlyPayment(input.principal, input.annualRate, input.months);
  const rate = input.annualRate / 100 / 12;
  let balance = input.principal;
  let paid = 0;
  let interest = 0;
  const years: LoanSummary['years'] = [];

  for (let month = 1; month <= input.months; month += 1) {
    const interestPart = balance * rate;
    // The last payment clears what is left, so the totals add up to the cent.
    const due = month === input.months ? balance + interestPart : payment;
    const principalPart = due - interestPart;
    balance = Math.max(0, balance - principalPart);
    paid += due;
    interest += interestPart;
    if (month % 12 === 0 || month === input.months) {
      years.push({
        year: Math.ceil(month / 12),
        paid: Math.round(paid * 100) / 100,
        interest: Math.round(interest * 100) / 100,
        balance: Math.round(balance * 100) / 100,
      });
    }
  }

  return {
    ok: true,
    summary: {
      monthlyPayment: Math.round(payment * 100) / 100,
      totalPaid: Math.round(paid * 100) / 100,
      totalInterest: Math.round(interest * 100) / 100,
      months: input.months,
      years,
    },
  };
}

/** Currency formatting that keeps the caller's chosen symbol. */
export function money(value: number, symbol: string): string {
  return `${symbol}${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
