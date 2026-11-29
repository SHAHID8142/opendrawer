// SPDX-License-Identifier: AGPL-3.0-or-later
// unit-converter: factor-based conversion for everyday units. Temperature is the one
// family that is not a plain factor, so it has its own pair of functions. Pure.

export type UnitId = string;

export interface Unit {
  id: UnitId;
  label: string;
  /** How many base units one of this unit is worth. */
  factor: number;
  /** Short suffix shown next to the number. */
  suffix: string;
}

export interface UnitGroup {
  id: string;
  label: string;
  base: string;
  units: Unit[];
}

export const UNIT_GROUPS: UnitGroup[] = [
  {
    id: 'length',
    label: 'Length',
    base: 'metre',
    units: [
      { id: 'mm', label: 'Millimetre', factor: 0.001, suffix: 'mm' },
      { id: 'cm', label: 'Centimetre', factor: 0.01, suffix: 'cm' },
      { id: 'm', label: 'Metre', factor: 1, suffix: 'm' },
      { id: 'km', label: 'Kilometre', factor: 1000, suffix: 'km' },
      { id: 'in', label: 'Inch', factor: 0.0254, suffix: 'in' },
      { id: 'ft', label: 'Foot', factor: 0.3048, suffix: 'ft' },
      { id: 'yd', label: 'Yard', factor: 0.9144, suffix: 'yd' },
      { id: 'mi', label: 'Mile', factor: 1609.344, suffix: 'mi' },
      { id: 'nmi', label: 'Nautical mile', factor: 1852, suffix: 'nmi' },
    ],
  },
  {
    id: 'mass',
    label: 'Weight',
    base: 'kilogram',
    units: [
      { id: 'mg', label: 'Milligram', factor: 0.000001, suffix: 'mg' },
      { id: 'g', label: 'Gram', factor: 0.001, suffix: 'g' },
      { id: 'kg', label: 'Kilogram', factor: 1, suffix: 'kg' },
      { id: 't', label: 'Tonne', factor: 1000, suffix: 't' },
      { id: 'oz', label: 'Ounce', factor: 0.028349523125, suffix: 'oz' },
      { id: 'lb', label: 'Pound', factor: 0.45359237, suffix: 'lb' },
      { id: 'st', label: 'Stone', factor: 6.35029318, suffix: 'st' },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    base: 'litre',
    units: [
      { id: 'ml', label: 'Millilitre', factor: 0.001, suffix: 'ml' },
      { id: 'l', label: 'Litre', factor: 1, suffix: 'L' },
      { id: 'm3', label: 'Cubic metre', factor: 1000, suffix: 'm³' },
      { id: 'tsp', label: 'Teaspoon (US)', factor: 0.00492892159375, suffix: 'tsp' },
      { id: 'tbsp', label: 'Tablespoon (US)', factor: 0.01478676478125, suffix: 'tbsp' },
      { id: 'cup', label: 'Cup (US)', factor: 0.2365882365, suffix: 'cup' },
      { id: 'floz', label: 'Fluid ounce (US)', factor: 0.0295735295625, suffix: 'fl oz' },
      { id: 'pt', label: 'Pint (US)', factor: 0.473176473, suffix: 'pt' },
      { id: 'qt', label: 'Quart (US)', factor: 0.946352946, suffix: 'qt' },
      { id: 'gal', label: 'Gallon (US)', factor: 3.785411784, suffix: 'gal' },
    ],
  },
  {
    id: 'area',
    label: 'Area',
    base: 'square metre',
    units: [
      { id: 'cm2', label: 'Square centimetre', factor: 0.0001, suffix: 'cm²' },
      { id: 'm2', label: 'Square metre', factor: 1, suffix: 'm²' },
      { id: 'ha', label: 'Hectare', factor: 10000, suffix: 'ha' },
      { id: 'km2', label: 'Square kilometre', factor: 1000000, suffix: 'km²' },
      { id: 'ft2', label: 'Square foot', factor: 0.09290304, suffix: 'ft²' },
      { id: 'yd2', label: 'Square yard', factor: 0.83612736, suffix: 'yd²' },
      { id: 'acre', label: 'Acre', factor: 4046.8564224, suffix: 'ac' },
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    base: 'metre per second',
    units: [
      { id: 'mps', label: 'Metres per second', factor: 1, suffix: 'm/s' },
      { id: 'kph', label: 'Kilometres per hour', factor: 0.2777777777777778, suffix: 'km/h' },
      { id: 'mph', label: 'Miles per hour', factor: 0.44704, suffix: 'mph' },
      { id: 'knot', label: 'Knot', factor: 0.5144444444444445, suffix: 'kn' },
    ],
  },
  {
    id: 'time',
    label: 'Time',
    base: 'second',
    units: [
      { id: 'ms', label: 'Millisecond', factor: 0.001, suffix: 'ms' },
      { id: 's', label: 'Second', factor: 1, suffix: 's' },
      { id: 'min', label: 'Minute', factor: 60, suffix: 'min' },
      { id: 'h', label: 'Hour', factor: 3600, suffix: 'h' },
      { id: 'd', label: 'Day', factor: 86400, suffix: 'd' },
      { id: 'wk', label: 'Week', factor: 604800, suffix: 'wk' },
    ],
  },
  {
    id: 'data',
    label: 'Data size',
    base: 'byte',
    units: [
      { id: 'b', label: 'Byte', factor: 1, suffix: 'B' },
      { id: 'kb', label: 'Kilobyte (1000 B)', factor: 1000, suffix: 'kB' },
      { id: 'kib', label: 'Kibibyte (1024 B)', factor: 1024, suffix: 'KiB' },
      { id: 'mb', label: 'Megabyte (1000 kB)', factor: 1000000, suffix: 'MB' },
      { id: 'mib', label: 'Mebibyte (1024 KiB)', factor: 1048576, suffix: 'MiB' },
      { id: 'gb', label: 'Gigabyte (1000 MB)', factor: 1000000000, suffix: 'GB' },
      { id: 'gib', label: 'Gibibyte (1024 MiB)', factor: 1073741824, suffix: 'GiB' },
      { id: 'tb', label: 'Terabyte (1000 GB)', factor: 1000000000000, suffix: 'TB' },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    base: 'celsius',
    units: [
      { id: 'c', label: 'Celsius', factor: 1, suffix: '°C' },
      { id: 'f', label: 'Fahrenheit', factor: 1, suffix: '°F' },
      { id: 'k', label: 'Kelvin', factor: 1, suffix: 'K' },
    ],
  },
];

export function groupById(id: string): UnitGroup | undefined {
  return UNIT_GROUPS.find((group) => group.id === id);
}

export function unitById(group: UnitGroup, id: string): Unit | undefined {
  return group.units.find((unit) => unit.id === id);
}

/** Converts within one group. Returns null when the units do not belong to it. */
export function convert(value: number, group: UnitGroup, fromId: string, toId: string): number | null {
  const from = unitById(group, fromId);
  const to = unitById(group, toId);
  if (!from || !to) return null;
  if (group.id === 'temperature') return convertTemperature(value, fromId, toId);
  return (value * from.factor) / to.factor;
}

function convertTemperature(value: number, fromId: string, toId: string): number | null {
  const toCelsius = (input: number): number => (fromId === 'c' ? input : fromId === 'f' ? ((input - 32) * 5) / 9 : input - 273.15);
  const fromCelsius = (input: number): number => (toId === 'c' ? input : toId === 'f' ? (input * 9) / 5 + 32 : input + 273.15);
  return fromCelsius(toCelsius(value));
}

/** Rejects text that is not a plain decimal number; commas and stray spaces are refused. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '' || !/^-?\d*\.?\d+(?:[eE][+-]?\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** Formats a result without pretending to more precision than the input had. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const magnitude = Math.abs(value);
  if (magnitude !== 0 && (magnitude < 0.000001 || magnitude >= 1e15)) return value.toExponential(6);
  const rounded = Number(value.toPrecision(10));
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 10 });
}
