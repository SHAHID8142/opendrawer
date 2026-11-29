// SPDX-License-Identifier: AGPL-3.0-or-later
// bmi-calculator: body mass index from weight and height, with the WHO band and the
// weight range that band implies. Pure; it is arithmetic, not medical advice.

export type WeightUnit = 'kg' | 'lb';
export type HeightUnit = 'cm' | 'ftin';

export interface BmiInput {
  weight: number;
  weightUnit: WeightUnit;
  height: number;
  heightUnit: HeightUnit;
  /** Inches part when the height is entered as feet and inches. */
  inches?: number;
}

export interface BmiResult {
  bmi: number;
  band: string;
  /** Weight range for this height at BMI 18.5–24.9, in the entered weight unit. */
  healthyRange: { low: number; high: number };
}

export type BmiOutcome = { ok: true; result: BmiResult } | { ok: false; message: string };

const LB_PER_KG = 2.2046226218;
const CM_PER_INCH = 2.54;

export function toKilograms(weight: number, unit: WeightUnit): number {
  return unit === 'kg' ? weight : weight / LB_PER_KG;
}

export function toMetres(height: number, unit: HeightUnit, inches = 0): number {
  if (unit === 'cm') return height / 100;
  return (height * 12 + inches) * CM_PER_INCH / 100;
}

/** WHO adult bands: under 18.5, 18.5–24.9, 25–29.9, 30 and above. */
export function bandFor(bmi: number): string {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Healthy range';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}

export function calculateBmi(input: BmiInput): BmiOutcome {
  if (!Number.isFinite(input.weight) || input.weight <= 0) return { ok: false, message: 'Enter a weight above zero.' };
  if (!Number.isFinite(input.height) || input.height <= 0) return { ok: false, message: 'Enter a height above zero.' };
  if (input.heightUnit === 'ftin' && (!Number.isFinite(input.inches ?? 0) || (input.inches ?? 0) < 0 || (input.inches ?? 0) >= 12)) {
    return { ok: false, message: 'The inches part must be between 0 and 11.' };
  }

  const kg = toKilograms(input.weight, input.weightUnit);
  const metres = toMetres(input.height, input.heightUnit, input.inches ?? 0);
  if (metres < 0.5 || metres > 2.8) return { ok: false, message: 'Enter a height between 50 cm and 2.8 m.' };
  if (kg > 500) return { ok: false, message: 'Enter a weight below 500 kg (1100 lb).' };

  const bmi = kg / (metres * metres);
  const lowKg = 18.5 * metres * metres;
  const highKg = 24.9 * metres * metres;
  const back = (value: number): number => (input.weightUnit === 'kg' ? value : value * LB_PER_KG);

  return {
    ok: true,
    result: {
      bmi,
      band: bandFor(bmi),
      healthyRange: { low: back(lowKg), high: back(highKg) },
    },
  };
}

export function round(value: number, places = 1): number {
  const factor = Math.pow(10, places);
  return Math.round(value * factor) / factor;
}
