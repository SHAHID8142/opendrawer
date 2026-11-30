// SPDX-License-Identifier: AGPL-3.0-or-later
// Unit tests for image-palette: bucketing, merging, shares, contrast and the export formats.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_COLOURS,
  contrast,
  extractPalette,
  hexOf,
  luminance,
  paletteCss,
  paletteJson,
  paletteText,
} from '../../src/tools/image-palette/palette.ts';

/** Builds an RGBA buffer from [r, g, b, count] runs, so the tests read like a picture. */
function pixelsFrom(runs: Array<[number, number, number, number]>): Uint8ClampedArray {
  const total = runs.reduce((sum, run) => sum + run[3], 0);
  const data = new Uint8ClampedArray(total * 4);
  let at = 0;
  for (const [r, g, b, count] of runs) {
    for (let i = 0; i < count; i += 1) {
      data[at] = r;
      data[at + 1] = g;
      data[at + 2] = b;
      data[at + 3] = 255;
      at += 4;
    }
  }
  return data;
}

test('hex is lower case, padded and clamped', () => {
  assert.equal(hexOf(0, 0, 0), '#000000');
  assert.equal(hexOf(255, 255, 255), '#ffffff');
  assert.equal(hexOf(11, 5, 255), '#0b05ff');
  assert.equal(hexOf(-20, 300, 128), '#00ff80');
});

test('a flat picture reports one colour covering everything', () => {
  const swatches = extractPalette(pixelsFrom([[30, 90, 160, 400]]), 6);
  assert.equal(swatches.length, 1);
  assert.equal(swatches[0]?.hex, '#1e5aa0');
  assert.equal(swatches[0]?.share, 1);
});

test('an even split reports two colours with half the share each', () => {
  const swatches = extractPalette(pixelsFrom([[255, 0, 0, 50], [0, 0, 255, 50]]), 4);
  assert.equal(swatches.length, 2);
  assert.deepEqual(swatches.map((swatch) => swatch.hex).sort(), ['#0000ff', '#ff0000']);
  for (const swatch of swatches) assert.ok(Math.abs(swatch.share - 0.5) < 0.01);
});

test('near-identical colours are merged instead of filling every slot', () => {
  // Three blues four steps apart: a real photo gradient, not three separate colours.
  const swatches = extractPalette(pixelsFrom([[40, 80, 120, 40], [42, 82, 122, 40], [44, 84, 124, 40]]), 8);
  assert.equal(swatches.length, 1);
});

test('transparent pixels are ignored rather than counted as black', () => {
  const data = new Uint8ClampedArray(4 * 8);
  // Four opaque red pixels, four fully transparent (which are black in RGB terms).
  for (let i = 0; i < 4; i += 1) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 0;
    data[i * 4 + 2] = 0;
    data[i * 4 + 3] = 255;
  }
  const swatches = extractPalette(data, 4);
  assert.equal(swatches.length, 1);
  assert.equal(swatches[0]?.hex, '#ff0000');
});

test('the requested colour count is capped', () => {
  const runs: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 40; i += 1) runs.push([i * 6, 255 - i * 6, (i * 13) % 255, 5]);
  const swatches = extractPalette(pixelsFrom(runs), 99);
  assert.ok(swatches.length <= MAX_COLOURS);
  assert.ok(swatches.length > 2);
});

test('an empty buffer produces no palette instead of throwing', () => {
  assert.deepEqual(extractPalette(new Uint8ClampedArray(0), 6), []);
});

test('contrast follows WCAG and picks a readable label colour', () => {
  assert.equal(contrast(luminance(255, 255, 255), 0), 21);
  assert.ok(contrast(luminance(30, 30, 30), 1) > 15);
  const dark = extractPalette(pixelsFrom([[10, 10, 10, 10]]), 1)[0];
  assert.equal(dark?.textHex, '#ffffff');
  const light = extractPalette(pixelsFrom([[250, 250, 250, 10]]), 1)[0];
  assert.equal(light?.textHex, '#000000');
});

test('the export formats are valid and stable', () => {
  const swatches = extractPalette(pixelsFrom([[255, 0, 0, 3], [0, 128, 255, 1]]), 2);
  const css = paletteCss(swatches);
  assert.match(css, /^:root \{\n {2}--swatch-1: #[0-9a-f]{6};/);
  assert.equal(css.trimEnd().endsWith('}'), true);

  const parsed = JSON.parse(paletteJson(swatches, 'photo.png')) as {
    source: string;
    colours: Array<{ hex: string; rgb: number[]; share: number }>;
  };
  assert.equal(parsed.source, 'photo.png');
  assert.equal(parsed.colours.length, 2);
  assert.deepEqual(parsed.colours[0]?.rgb.length, 3);

  assert.equal(paletteText(swatches), swatches.map((swatch) => swatch.hex).join(', '));
});
