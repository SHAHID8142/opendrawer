// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves resize maths: aspect kept, rounding sane, fit never enlarges, names unique.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  computeTargetSize,
  describeResize,
  resizeFileName,
  uniqueResizeName,
} from '../../src/tools/resize-image/resize.ts';

test('percent scaling keeps the aspect ratio and rounds to whole pixels', () => {
  const result = computeTargetSize(101, 50, { kind: 'percent', percent: 50 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.size, { width: 51, height: 25 });
});

test('percent scaling never produces a zero side', () => {
  const result = computeTargetSize(3, 2, { kind: 'percent', percent: 1 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.size, { width: 1, height: 1 });
});

test('fit-within scales down to touch the box without overshooting', () => {
  const result = computeTargetSize(2000, 1000, { kind: 'fit', maxWidth: 500, maxHeight: 400 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.size, { width: 500, height: 250 });
});

test('fit-within never enlarges a smaller image', () => {
  const result = computeTargetSize(100, 80, { kind: 'fit', maxWidth: 500, maxHeight: 400 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.size, { width: 100, height: 80 });
});

test('out-of-range percentages and dimensions are refused', () => {
  assert.equal(computeTargetSize(10, 10, { kind: 'percent', percent: 0 }).ok, false);
  assert.equal(computeTargetSize(10, 10, { kind: 'percent', percent: 501 }).ok, false);
  assert.equal(computeTargetSize(10, 10, { kind: 'fit', maxWidth: 0, maxHeight: 100 }).ok, false);
});

test('filenames keep the base and switch the extension', () => {
  assert.equal(resizeFileName('photo.PNG', 'jpeg'), 'photo-resized.jpg');
  assert.equal(resizeFileName('holiday snap.png', 'png'), 'holiday snap-resized.png');
});

test('duplicate names get a counter so ZIP entries stay unique', () => {
  const used = new Set<string>();
  const first = uniqueResizeName('a-resized.png', used);
  const second = uniqueResizeName('a-resized.png', used);
  assert.equal(first, 'a-resized.png');
  assert.equal(second, 'a-resized-2.png');
});

test('describeResize states the rule in plain words', () => {
  assert.equal(describeResize({ kind: 'percent', percent: 50 }), 'Scaled to 50%');
  assert.equal(describeResize({ kind: 'fit', maxWidth: 800, maxHeight: 600 }), 'Fitted within 800 × 600 px (never enlarged)');
});
