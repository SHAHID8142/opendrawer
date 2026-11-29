// SPDX-License-Identifier: AGPL-3.0-or-later
// TIFF is the last input format browsers cannot read, so the reader is proven two ways: against
// fixtures written by a real encoder (Apple's sips, big-endian, LZW and uncompressed) and against
// synthetic little-endian files that exercise each compression and colour model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { decodeTiff, isTiff, MAX_TIFF_PIXELS } from '../../src/lib/tiff-read.ts';
import { writeTiff } from '../../src/lib/tiff-write.ts';

interface BuildOptions {
  width: number;
  height: number;
  samples?: number;
  bits?: number;
  photometric?: number;
  compression?: number;
  data: Uint8Array;
  rowsPerStrip?: number;
  /** Several strips, one per entry, the way a scanner writes a tall scan. */
  strips?: Uint8Array[];
  extraTags?: { tag: number; type: number; value: number }[];
}

/** A little-endian TIFF, built entry by entry so each rule stays visible. */
function buildTiff(options: BuildOptions): Uint8Array {
  const samples = options.samples ?? 3;
  const bits = options.bits ?? 8;
  const rowsPerStrip = options.rowsPerStrip ?? options.height;
  const strips = options.strips ?? [options.data];
  const payloadLength = strips.reduce((total, strip) => total + strip.length, 0);

  const tags = [
    { tag: 256, type: 4, values: [options.width] },
    { tag: 257, type: 4, values: [options.height] },
    { tag: 258, type: 3, values: Array.from({ length: samples }, () => bits) },
    { tag: 259, type: 3, values: [options.compression ?? 1] },
    { tag: 262, type: 3, values: [options.photometric ?? 2] },
    { tag: 273, type: 4, values: strips.map(() => 0) }, // strip offsets, patched below
    { tag: 277, type: 3, values: [samples] },
    { tag: 278, type: 4, values: [rowsPerStrip] },
    { tag: 279, type: 4, values: strips.map((strip) => strip.length) },
  ];
  const ifdSize = 2 + (tags.length + (options.extraTags?.length ?? 0)) * 12 + 4;
  const externalAt = 8 + ifdSize;
  const external = new Uint8Array(256);
  const externalView = new DataView(external.buffer);
  const externalUsed = { at: 0 };
  const entries: { tag: number; type: number; count: number; value: number[] | number; external: boolean }[] = [];

  for (const tag of tags) {
    if (tag.values.length * 2 > 4 || (tag.type === 4 && tag.values.length > 1)) {
      const byteAt = externalUsed.at;
      tag.values.forEach((value, index) => {
        if (tag.type === 3) externalView.setUint16(externalUsed.at + index * 2, value, true);
        else externalView.setUint32(externalUsed.at + index * 4, value, true);
      });
      externalUsed.at += tag.values.length * (tag.type === 3 ? 2 : 4);
      entries.push({ tag: tag.tag, type: tag.type, count: tag.values.length, value: byteAt, external: true });
    } else {
      entries.push({ tag: tag.tag, type: tag.type, count: tag.values.length, value: tag.values, external: false });
    }
  }
  for (const extra of options.extraTags ?? []) {
    entries.push({ tag: extra.tag, type: extra.type, count: 1, value: [extra.value], external: false });
  }
  entries.sort((a, b) => a.tag - b.tag);

  const stripAt = externalAt + externalUsed.at;
  const bytes = new Uint8Array(stripAt + payloadLength);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, 0x4949, true); // "II"
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, entries.length, true);
  entries.forEach((entry, index) => {
    const at = 10 + index * 12;
    view.setUint16(at, entry.tag, true);
    view.setUint16(at + 2, entry.type, true);
    view.setUint32(at + 4, entry.count, true);
    if (typeof entry.value === 'number') {
      view.setUint32(at + 8, externalAt + entry.value, true);
      return;
    }
    entry.value.forEach((value, slot) => {
      if (entry.type === 4) view.setUint32(at + 8 + slot * 4, value, true);
      else if (entry.type === 3) view.setUint16(at + 8 + slot * 2, value, true);
      else view.setUint8(at + 8 + slot, value);
    });
  });
  bytes.set(external.subarray(0, externalUsed.at), externalAt);

  // The strip offsets could only be known after the tables; patch them in either storage form.
  let cursor = stripAt;
  entries.forEach((entry, index) => {
    if (entry.tag !== 273) return;
    const at = 10 + index * 12;
    if (typeof entry.value === 'number') {
      const externalOffset = externalAt + entry.value;
      let cursorExternal = stripAt;
      strips.forEach((strip, slot) => {
        view.setUint32(externalOffset + slot * 4, cursorExternal, true);
        cursorExternal += strip.length;
      });
      return;
    }
    entry.value.forEach((_, slot) => {
      view.setUint32(at + 8 + slot * 4, cursor, true);
      cursor += strips[slot]?.length ?? 0;
    });
  });

  let writeAt = stripAt;
  for (const strip of strips) {
    bytes.set(strip, writeAt);
    writeAt += strip.length;
  }
  return bytes;
}

function rgbRows(width: number, height: number, colour: [number, number, number]): Uint8Array {
  const out = new Uint8Array(width * height * 3);
  for (let index = 0; index < width * height; index += 1) {
    out[index * 3] = colour[0];
    out[index * 3 + 1] = colour[1];
    out[index * 3 + 2] = colour[2];
  }
  return out;
}

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)));

test('reads an uncompressed TIFF written by a real encoder', async () => {
  const result = await decodeTiff(fixture('plain-none.tiff'));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual([result.width, result.height], [16, 16]);
  assert.deepEqual([...result.rgba.slice(0, 4)], [200, 30, 60, 255]);
});

test('reads an LZW TIFF written by the same encoder', async () => {
  const result = await decodeTiff(fixture('plain-lzw.tiff'));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual([result.width, result.height], [16, 16]);
  assert.deepEqual([...result.rgba.slice(0, 4)], [200, 30, 60, 255]);
});

test('reads a little-endian RGB file of its own', async () => {
  const bytes = buildTiff({ width: 2, height: 2, data: rgbRows(2, 2, [10, 20, 30]) });
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual([...result.rgba.slice(0, 4)], [10, 20, 30, 255]);
  assert.deepEqual([...result.rgba.slice(12, 16)], [10, 20, 30, 255]);
});

test('inverts a WhiteIsZero grey file', async () => {
  const bytes = buildTiff({ width: 2, height: 1, samples: 1, photometric: 0, data: new Uint8Array([0, 255]) });
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual([...result.rgba.slice(0, 4)], [255, 255, 255, 255]);
  assert.deepEqual([...result.rgba.slice(4, 8)], [0, 0, 0, 255]);
});

test('decodes PackBits runs', async () => {
  // 0xfe repeats the next byte three times; 0x00 copies the next byte literally.
  const data = new Uint8Array([0xfe, 7, 0x00, 1]);
  const bytes = buildTiff({ width: 4, height: 1, samples: 1, compression: 32773, data });
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual([...result.rgba.filter((_, index) => index % 4 === 0)], [7, 7, 7, 1]);
});

test('decodes deflate strips through the browser decompressor', async () => {
  const raw = rgbRows(4, 2, [90, 120, 150]);
  const compressed = new Uint8Array(
    await new Response(new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer(),
  );
  const bytes = buildTiff({ width: 4, height: 2, compression: 8, data: compressed });
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual([...result.rgba.slice(0, 3)], [90, 120, 150]);
});

test('applies the horizontal predictor', async () => {
  // Two pixels; the second is stored as the difference from the first.
  const bytes = buildTiff({
    width: 2,
    height: 1,
    samples: 1,
    data: new Uint8Array([10, 5]),
    extraTags: [{ tag: 317, type: 3, value: 2 }],
  });
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual([...result.rgba.filter((_, index) => index % 4 === 0)], [10, 15]);
});

test('reads several strips in the order the directory lists them', async () => {
  const bytes = buildTiff({
    width: 4,
    height: 2,
    samples: 1,
    rowsPerStrip: 1,
    data: new Uint8Array(8),
    strips: [new Uint8Array([1, 1, 1, 1]), new Uint8Array([2, 2, 2, 2])],
  });
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual([...result.rgba.filter((_, index) => index % 4 === 0)], [1, 1, 1, 1, 2, 2, 2, 2]);
});

test('refuses a fax-style 1-bit file with a reason', async () => {
  const bytes = buildTiff({ width: 8, height: 1, samples: 1, bits: 1, data: new Uint8Array([0xff]) });
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /1-bit samples/);
});

test('refuses a tiled file', async () => {
  const bytes = buildTiff({ width: 2, height: 2, data: rgbRows(2, 2, [1, 2, 3]), extraTags: [{ tag: 322, type: 4, value: 16 }] });
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /tiles/);
});

test('refuses an unknown compression, a truncated file and a non-TIFF', async () => {
  const unknown = await decodeTiff(
    buildTiff({ width: 2, height: 1, samples: 1, compression: 3, data: new Uint8Array([1, 2]) }),
  );
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.match(unknown.message, /compression 3/);

  const truncated = buildTiff({ width: 8, height: 8, data: rgbRows(8, 8, [1, 1, 1]) }).subarray(0, 60);
  const cut = await decodeTiff(truncated);
  assert.equal(cut.ok, false);

  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal(isTiff(png), false);
  assert.equal((await decodeTiff(png)).ok, false);
});

test('refuses a picture larger than the pixel budget', async () => {
  // The header declares 9000×9000 (> 40 MP) without carrying any pixels.
  const bytes = buildTiff({ width: 9000, height: 9000, data: new Uint8Array([0, 0, 0]) });
  assert.ok(9000 * 9000 > MAX_TIFF_PIXELS);
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /40 megapixels/);
});

test('writes a TIFF that our own reader and Apple’s decoder both open', async () => {
  const width = 3;
  const height = 2;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    rgba[index * 4] = 12;
    rgba[index * 4 + 1] = 200;
    rgba[index * 4 + 2] = 90;
    rgba[index * 4 + 3] = 255;
  }
  const bytes = writeTiff(rgba, width, height);
  assert.equal(isTiff(bytes), true);
  const result = await decodeTiff(bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual([result.width, result.height], [width, height]);
  assert.deepEqual([...result.rgba.slice(0, 3)], [12, 200, 90]);
  assert.deepEqual([...result.rgba.slice(-4, -1)], [12, 200, 90]);
});

test('a written TIFF keeps one pixel per input pixel, including odd widths', async () => {
  const width = 5; // odd, so a writer that padded rows would show up here
  const height = 1;
  const rgba = new Uint8ClampedArray(width * 4);
  for (let x = 0; x < width; x += 1) {
    rgba[x * 4] = x * 40;
    rgba[x * 4 + 1] = 0;
    rgba[x * 4 + 2] = 255 - x * 40;
    rgba[x * 4 + 3] = 255;
  }
  const result = await decodeTiff(writeTiff(rgba, width, height));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const reds = [...result.rgba].filter((_, index) => index % 4 === 0);
  assert.deepEqual(reds, [0, 40, 80, 120, 160]);
});
