// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the pure scan helpers: quarter-turn sizes and the cleanup filter string.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  canvasFilterStyle,
  MAX_SCAN_IMAGES,
  rotatedSize,
} from '../../src/tools/scan-to-pdf/engine.ts';

test('quarter turns swap the sides, half turns do not', () => {
  assert.deepEqual(rotatedSize(400, 300, 0), { width: 400, height: 300 });
  assert.deepEqual(rotatedSize(400, 300, 90), { width: 300, height: 400 });
  assert.deepEqual(rotatedSize(400, 300, 180), { width: 400, height: 300 });
  assert.deepEqual(rotatedSize(400, 300, 270), { width: 300, height: 400 });
});

test('the filter string reflects grayscale and contrast choices', () => {
  assert.equal(canvasFilterStyle(false, 1), 'none');
  assert.equal(canvasFilterStyle(true, 1), 'grayscale(1)');
  assert.equal(canvasFilterStyle(false, 1.2), 'contrast(1.2)');
  assert.equal(canvasFilterStyle(true, 1.5), 'grayscale(1) contrast(1.5)');
});

test('the image cap is generous but real', () => {
  assert.ok(MAX_SCAN_IMAGES >= 10);
});
