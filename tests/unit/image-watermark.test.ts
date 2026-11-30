// SPDX-License-Identifier: AGPL-3.0-or-later
// The watermark keeps the picture, so its geometry has to be right: anchors inside the frame,
// tiling that covers the canvas, and refusals instead of invisible marks.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  anchorPosition,
  fontSizeFor,
  tilePositions,
  validateWatermark,
  type WatermarkSettings,
} from '../../src/tools/image-watermark/engine.ts';

const canvas = { width: 1000, height: 600 };
const box = { width: 200, height: 60 };

const base: WatermarkSettings = {
  text: 'Draft',
  opacity: 0.5,
  scale: 0.5,
  anchor: 'bottom-right',
  tiled: false,
  margin: 0.05,
};

test('each anchor lands inside the frame with the margin it was given', () => {
  const topLeft = anchorPosition('top-left', canvas, box, 0.05);
  assert.equal(topLeft.x, 30); // 5% of the shorter side (600)
  assert.equal(topLeft.y, 30);

  const bottomRight = anchorPosition('bottom-right', canvas, box, 0.05);
  assert.equal(bottomRight.x, canvas.width - box.width - 30);
  assert.equal(bottomRight.y, canvas.height - box.height - 30);

  const centre = anchorPosition('center', canvas, box, 0.05);
  assert.equal(centre.x, Math.round((canvas.width - box.width) / 2));
  assert.equal(centre.y, Math.round((canvas.height - box.height) / 2));

  for (const anchor of ['top-center', 'middle-left', 'middle-right', 'bottom-center'] as const) {
    const position = anchorPosition(anchor, canvas, box, 0.05);
    assert.ok(position.x >= 0 && position.x + box.width <= canvas.width, anchor);
    assert.ok(position.y >= 0 && position.y + box.height <= canvas.height, anchor);
  }
});

test('the margin is capped so a huge value cannot push the mark off the picture', () => {
  const position = anchorPosition('top-left', canvas, box, 5);
  assert.ok(position.x <= canvas.width * 0.2);
  assert.ok(position.y <= canvas.height * 0.2);
});

test('tiling covers the whole canvas, including the edges', () => {
  const positions = tilePositions(canvas, box);
  assert.ok(positions.length >= 6);
  const xs = positions.map((p) => p.x);
  const ys = positions.map((p) => p.y);
  assert.ok(Math.min(...xs) <= 0);
  assert.ok(Math.max(...xs) + box.width >= canvas.width);
  assert.ok(Math.min(...ys) <= 0);
  assert.ok(Math.max(...ys) + box.height >= canvas.height);
});

test('font size follows the shorter side and never collapses', () => {
  const wide = fontSizeFor(4000, 500, 1);
  const small = fontSizeFor(40, 40, 0.1);
  assert.ok(wide >= 80 && wide <= 90);
  assert.ok(small >= 10);
});

test('validation refuses marks that would be invisible or empty', () => {
  assert.equal(validateWatermark(base), null);
  assert.ok(validateWatermark({ ...base, text: '   ' }));
  assert.ok(validateWatermark({ ...base, opacity: 0 }));
  assert.ok(validateWatermark({ ...base, scale: 0.05 }));
  assert.ok(validateWatermark({ ...base, scale: 2 }));
});
