// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the attempt ladder shrinks monotonically and the size maths behave at the edges.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  LOSSLESS_LABEL,
  RASTER_LADDER,
  TOTAL_STAGES,
  fitsTarget,
  keepSmaller,
  targetLabel,
} from '../../src/tools/compress-to-size/planner.ts';

test('the raster ladder gets strictly coarser stage by stage', () => {
  for (let index = 1; index < RASTER_LADDER.length; index += 1) {
    const previous = RASTER_LADDER[index - 1];
    const current = RASTER_LADDER[index];
    assert.ok(
      current.dpi <= previous.dpi && current.quality <= previous.quality,
      `stage ${index} must not be finer than stage ${index - 1}`,
    );
  }
});

test('the total stage count includes the lossless rebuild', () => {
  assert.equal(TOTAL_STAGES, RASTER_LADDER.length + 1);
  assert.equal(LOSSLESS_LABEL, 'Lossless rebuild');
});

test('fitsTarget accepts a file at or under the target and rejects bigger', () => {
  assert.equal(fitsTarget(200 * 1024, 200 * 1024), true);
  assert.equal(fitsTarget(199 * 1024, 200 * 1024), true);
  assert.equal(fitsTarget(201 * 1024, 200 * 1024), false);
  assert.equal(fitsTarget(0, 200 * 1024), false);
});

test('keepSmaller tracks the smallest candidate', () => {
  const small = { bytes: new Uint8Array(10), label: 'small', reached: false, stagesTried: 2 };
  const large = { bytes: new Uint8Array(20), label: 'large', reached: false, stagesTried: 3 };
  assert.equal(keepSmaller(small, large), small);
  assert.equal(keepSmaller(large, small), small);
});

test('targetLabel reads naturally in KB and MB', () => {
  assert.equal(targetLabel(200 * 1024), '200 KB');
  assert.equal(targetLabel(1024 * 1024), '1 MB');
  assert.equal(targetLabel(1536 * 1024), '2 MB');
});
