// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the unit converter's factors, the temperature formulas and the number parser.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { convert, formatNumber, groupById, parseNumber } from '../../src/tools/unit-converter/units.ts';

const length = groupById('length')!;
const temperature = groupById('temperature')!;
const data = groupById('data')!;

test('converts metric to imperial and back', () => {
  assert.equal(Math.round((convert(1, length, 'm', 'ft') ?? 0) * 1000) / 1000, 3.281);
  assert.equal(Math.round((convert(1, length, 'mi', 'km') ?? 0) * 1000) / 1000, 1.609);
  assert.equal(convert(100, length, 'cm', 'm'), 1);
});

test('temperature is an affine formula, not a factor', () => {
  assert.equal(convert(0, temperature, 'c', 'f'), 32);
  assert.equal(convert(100, temperature, 'c', 'f'), 212);
  assert.equal(Math.round(convert(212, temperature, 'f', 'c') ?? 0), 100);
  assert.equal(convert(0, temperature, 'c', 'k'), 273.15);
  assert.equal(Math.round(convert(300, temperature, 'k', 'c') ?? 0), 27);
});

test('decimal and binary data sizes are separate units', () => {
  assert.equal(convert(1, data, 'mb', 'kb'), 1000);
  assert.equal(convert(1, data, 'mib', 'kib'), 1024);
  assert.equal(convert(1, data, 'gib', 'b'), 1073741824);
});

test('refuses text that is not a plain number', () => {
  assert.equal(parseNumber('12.5'), 12.5);
  assert.equal(parseNumber('-3'), -3);
  assert.equal(parseNumber('1e3'), 1000);
  assert.equal(parseNumber('1,5'), null);
  assert.equal(parseNumber('1/2'), null);
  assert.equal(parseNumber(''), null);
  assert.equal(parseNumber('12abc'), null);
});

test('unknown units convert to null instead of guessing', () => {
  assert.equal(convert(1, length, 'm', 'parsec'), null);
});

test('formatting keeps small and large values readable', () => {
  assert.equal(formatNumber(1.609344), '1.609344');
  assert.match(formatNumber(0.0000001), /e-7/);
});
