// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves BMI conversion, the WHO bands and the refusals around impossible input.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { bandFor, calculateBmi, round, toKilograms, toMetres } from '../../src/tools/bmi-calculator/bmi.ts';

test('units convert to kilograms and metres', () => {
  assert.equal(round(toKilograms(154, 'lb'), 2), 69.85);
  assert.equal(toMetres(175, 'cm'), 1.75);
  assert.equal(round(toMetres(5, 'ftin', 9), 3), 1.753);
});

test('calculates the index for metric and imperial input', () => {
  const metric = calculateBmi({ weight: 70, weightUnit: 'kg', height: 175, heightUnit: 'cm' });
  assert.equal(metric.ok, true);
  if (!metric.ok) return;
  assert.equal(round(metric.result.bmi), 22.9);
  assert.equal(metric.result.band, 'Healthy range');

  const imperial = calculateBmi({ weight: 154, weightUnit: 'lb', height: 5, heightUnit: 'ftin', inches: 9 });
  assert.equal(imperial.ok, true);
  if (!imperial.ok) return;
  assert.equal(round(imperial.result.bmi), 22.7);
});

test('the healthy range is reported in the unit that was entered', () => {
  const metric = calculateBmi({ weight: 70, weightUnit: 'kg', height: 175, heightUnit: 'cm' });
  assert.equal(metric.ok, true);
  if (!metric.ok) return;
  assert.equal(round(metric.result.healthyRange.low), 56.7);
  assert.equal(round(metric.result.healthyRange.high), 76.3);

  const pounds = calculateBmi({ weight: 154, weightUnit: 'lb', height: 175, heightUnit: 'cm' });
  assert.equal(pounds.ok, true);
  if (!pounds.ok) return;
  assert.ok(pounds.result.healthyRange.low > 120 && pounds.result.healthyRange.low < 130);
});

test('bands follow the WHO cut-offs', () => {
  assert.equal(bandFor(18.4), 'Underweight');
  assert.equal(bandFor(18.5), 'Healthy range');
  assert.equal(bandFor(24.9), 'Healthy range');
  assert.equal(bandFor(25), 'Overweight');
  assert.equal(bandFor(30), 'Obese');
});

test('refuses impossible bodies and bad inches', () => {
  assert.equal(calculateBmi({ weight: 0, weightUnit: 'kg', height: 175, heightUnit: 'cm' }).ok, false);
  assert.equal(calculateBmi({ weight: 70, weightUnit: 'kg', height: 0, heightUnit: 'cm' }).ok, false);
  assert.equal(calculateBmi({ weight: 70, weightUnit: 'kg', height: 30, heightUnit: 'cm' }).ok, false);
  assert.equal(calculateBmi({ weight: 70, weightUnit: 'kg', height: 5, heightUnit: 'ftin', inches: 12 }).ok, false);
  assert.equal(calculateBmi({ weight: 900, weightUnit: 'kg', height: 175, heightUnit: 'cm' }).ok, false);
});
