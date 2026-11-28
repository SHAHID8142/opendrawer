// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the long-image plan: scaling on the widest page, stacking maths, and every ceiling.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_CANVAS_HEIGHT,
  MAX_PAGES,
  planLongImage,
} from '../../src/tools/pdf-to-longimage/plan.ts';

const A4 = { width: 595.28, height: 841.89 };

test('scales every page to the target width on the widest page', () => {
  const plan = planLongImage([A4, { width: 420, height: 595 }], 800);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.ok(Math.abs(plan.plan.scale - 800 / 595.28) < 1e-9);
  assert.equal(plan.plan.canvasWidth, 800);
});

test('stacks page heights in order', () => {
  const plan = planLongImage([A4, A4], 595.28);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.plan.canvasHeight, Math.ceil(841.89 * 2));
});

test('refuses an empty document and out-of-range widths', () => {
  const empty = planLongImage([], 800);
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'NO_PAGES');
  const narrow = planLongImage([A4], 100);
  assert.equal(narrow.ok, false);
  if (!narrow.ok) assert.equal(narrow.code, 'INVALID_WIDTH');
  const wide = planLongImage([A4], 2000);
  assert.equal(wide.ok, false);
  if (!wide.ok) assert.equal(wide.code, 'INVALID_WIDTH');
});

test('refuses stacks above the height ceiling and the page cap', () => {
  const many: { width: number; height: number }[] = [];
  while (many.reduce((sum, page) => sum + page.height, 0) < MAX_CANVAS_HEIGHT + 500) {
    many.push(A4);
  }
  assert.ok(many.length <= MAX_PAGES, 'the height ceiling should trip before the page cap');
  const tall = planLongImage(many, 800);
  assert.equal(tall.ok, false);
  if (!tall.ok) assert.equal(tall.code, 'TOO_TALL');

  const capped = planLongImage(Array.from({ length: MAX_PAGES + 1 }, () => A4), 800);
  assert.equal(capped.ok, false);
  if (!capped.ok) assert.equal(capped.code, 'TOO_TALL');
});
