// SPDX-License-Identifier: AGPL-3.0-or-later
// The icon reader and the SVG sanitiser are the only new code paths that touch untrusted
// pictures, so both are tested against hand-built fixtures, including broken ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { bestIcoEntry, decodeIcoDib, icoEntryBytes, readIcoDirectory } from '../../src/lib/ico-read.ts';
import { MAX_SVG_SIDE, prepareSvgMarkup } from '../../src/lib/svg-raster.ts';

/** A 32-bit DIB of the given colours, bottom-up rows as the format stores them. */
function dib(width: number, height: number, colours: [number, number, number, number][], bitDepth = 32): Uint8Array {
  const bytesPerPixel = bitDepth / 8;
  const stride = Math.ceil((width * bitDepth) / 32) * 4;
  const pixels = stride * height;
  const out = new Uint8Array(40 + pixels);
  const view = new DataView(out.buffer);
  view.setUint32(0, 40, true);
  view.setInt32(4, width, true);
  view.setInt32(8, height * 2, true); // doubled: the AND mask counts as part of the height
  view.setUint16(12, 1, true);
  view.setUint16(14, bitDepth, true);
  view.setUint32(16, 0, true);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const colour = colours[y * width + x] ?? [0, 0, 0, 255];
      const at = 40 + (height - 1 - y) * stride + x * bytesPerPixel;
      out[at] = colour[2]; // B
      out[at + 1] = colour[1]; // G
      out[at + 2] = colour[0]; // R
      if (bitDepth === 32) out[at + 3] = colour[3];
    }
  }
  return out;
}

function ico(entries: { width: number; height: number; bitDepth: number; data: Uint8Array }[]): Uint8Array {
  const header = 6 + entries.length * 16;
  const total = entries.reduce((sum, entry) => sum + entry.data.length, header);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true);
  view.setUint16(4, entries.length, true);
  let offset = header;
  entries.forEach((entry, index) => {
    const base = 6 + index * 16;
    out[base] = entry.width >= 256 ? 0 : entry.width;
    out[base + 1] = entry.height >= 256 ? 0 : entry.height;
    view.setUint16(base + 6, entry.bitDepth, true);
    view.setUint32(base + 8, entry.data.length, true);
    view.setUint32(base + 12, offset, true);
    out.set(entry.data, offset);
    offset += entry.data.length;
  });
  return out;
}

const RED: [number, number, number, number] = [255, 0, 0, 255];
const BLUE: [number, number, number, number] = [0, 0, 255, 255];

test('reads an icon directory and its entry sizes', () => {
  const bytes = ico([
    { width: 16, height: 16, bitDepth: 32, data: dib(16, 16, Array.from({ length: 256 }, () => RED)) },
    { width: 256, height: 256, bitDepth: 32, data: dib(2, 2, [RED, BLUE, BLUE, RED]) },
  ]);
  const entries = readIcoDirectory(bytes);
  assert.ok(entries);
  assert.equal(entries.length, 2);
  assert.deepEqual(
    entries.map((entry) => [entry.width, entry.height, entry.bitDepth, entry.kind]),
    [
      [16, 16, 32, 'dib'],
      [256, 256, 32, 'dib'],
    ],
  );
});

test('the largest entry wins', () => {
  const bytes = ico([
    { width: 16, height: 16, bitDepth: 32, data: dib(4, 4, [RED, RED, RED, RED]) },
    { width: 48, height: 48, bitDepth: 32, data: dib(4, 4, [RED, RED, RED, RED]) },
  ]);
  const entries = readIcoDirectory(bytes);
  assert.ok(entries);
  assert.equal(bestIcoEntry(entries)?.width, 48);
});

test('decodes 32-bit pixels with their alpha and row order', () => {
  const bytes = ico([{ width: 2, height: 2, bitDepth: 32, data: dib(2, 2, [RED, BLUE, BLUE, RED]) }]);
  const entries = readIcoDirectory(bytes);
  assert.ok(entries);
  const entry = bestIcoEntry(entries);
  assert.ok(entry);
  const decoded = decodeIcoDib(icoEntryBytes(bytes, entry));
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  assert.equal(decoded.width, 2);
  assert.equal(decoded.height, 2);
  const pixel = (x: number, y: number) => [...decoded.rgba.slice((y * 2 + x) * 4, (y * 2 + x) * 4 + 4)];
  assert.deepEqual(pixel(0, 0), [255, 0, 0, 255]);
  assert.deepEqual(pixel(1, 0), [0, 0, 255, 255]);
  assert.deepEqual(pixel(0, 1), [0, 0, 255, 255]);
  assert.deepEqual(pixel(1, 1), [255, 0, 0, 255]);
});

test('decodes a 24-bit icon without an alpha channel', () => {
  const data = dib(2, 1, [RED, BLUE], 24);
  const bytes = ico([{ width: 2, height: 1, bitDepth: 24, data }]);
  const entries = readIcoDirectory(bytes);
  assert.ok(entries);
  const entry = bestIcoEntry(entries);
  assert.ok(entry);
  const decoded = decodeIcoDib(icoEntryBytes(bytes, entry));
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  assert.deepEqual([...decoded.rgba.slice(0, 4)], [255, 0, 0, 255]);
  assert.deepEqual([...decoded.rgba.slice(4, 8)], [0, 0, 255, 255]);
});

test('a PNG entry is passed through, not decoded as a bitmap', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  const bytes = ico([{ width: 32, height: 32, bitDepth: 32, data: png }]);
  const entries = readIcoDirectory(bytes);
  assert.ok(entries);
  assert.equal(entries[0]?.kind, 'png');
  assert.equal(icoEntryBytes(bytes, entries[0]!).length, png.length);
});

test('refuses files that are not icons', () => {
  assert.equal(readIcoDirectory(new TextEncoder().encode('not an icon at all, really')), null);
  assert.equal(readIcoDirectory(new Uint8Array(40)), null);
});

test('a truncated icon entry is refused with a reason', () => {
  const data = dib(4, 4, Array.from({ length: 16 }, () => RED)).subarray(0, 60);
  const decoded = decodeIcoDib(data);
  assert.equal(decoded.ok, false);
  if (decoded.ok) return;
  assert.match(decoded.message, /truncated|too small/);
});

test('an entry with an impossible height is refused', () => {
  const data = dib(4, 4, Array.from({ length: 16 }, () => RED));
  const view = new DataView(data.buffer);
  view.setInt32(8, 0, true);
  const decoded = decodeIcoDib(data);
  assert.equal(decoded.ok, false);
});

test('SVG markup keeps its drawing and loses its code', () => {
  const prepared = prepareSvgMarkup(
    '<svg width="120" height="80" onload="alert(1)"><script>alert(2)</script><rect width="120" height="80" fill="#f00"/></svg>',
  );
  assert.equal(prepared.ok, true);
  if (!prepared.ok) return;
  assert.equal(prepared.width, 120);
  assert.equal(prepared.height, 80);
  assert.match(prepared.markup, /<rect/);
  assert.doesNotMatch(prepared.markup, /script|onload|alert/);
  assert.match(prepared.markup, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
});

test('a remote reference is removed but an inline data URI stays', () => {
  const prepared = prepareSvgMarkup(
    '<svg viewBox="0 0 10 10"><image href="https://example.com/tracker.png" width="10" height="10"/><use xlink:href="#dot"/><image href="data:image/png;base64,AA" width="1" height="1"/></svg>',
  );
  assert.equal(prepared.ok, true);
  if (!prepared.ok) return;
  assert.doesNotMatch(prepared.markup, /example\.com/);
  assert.match(prepared.markup, /#dot/);
  assert.match(prepared.markup, /data:image\/png/);
});

test('size comes from the viewBox when there is no width or height', () => {
  const prepared = prepareSvgMarkup('<svg viewBox="0 0 24 12"><circle cx="6" cy="6" r="6"/></svg>');
  assert.equal(prepared.ok, true);
  if (!prepared.ok) return;
  assert.deepEqual([prepared.width, prepared.height], [24, 12]);
  assert.doesNotMatch(prepared.markup, /viewBox="0 0 24 12" viewBox/);
});

test('a huge canvas is clamped, keeping the aspect ratio', () => {
  const prepared = prepareSvgMarkup('<svg width="400000" height="200000"><rect width="1" height="1"/></svg>');
  assert.equal(prepared.ok, true);
  if (!prepared.ok) return;
  assert.equal(Math.max(prepared.width, prepared.height), MAX_SVG_SIDE);
  assert.equal(prepared.width / prepared.height, 2);
});

test('an SVG with no size at all still gets a square canvas', () => {
  const prepared = prepareSvgMarkup('<svg><rect width="4" height="4"/></svg>');
  assert.equal(prepared.ok, true);
  if (!prepared.ok) return;
  assert.equal(prepared.width, prepared.height);
});

test('a drawing inside units is measured in pixels', () => {
  const prepared = prepareSvgMarkup('<svg width="2in" height="1in"><rect width="1" height="1"/></svg>');
  assert.equal(prepared.ok, true);
  if (!prepared.ok) return;
  assert.deepEqual([prepared.width, prepared.height], [192, 96]);
});

test('files that are not complete drawings are refused', () => {
  assert.equal(prepareSvgMarkup('<html><body>hello</body></html>').ok, false);
  assert.equal(prepareSvgMarkup('<svg width="10"><rect/></svg>').ok, true);
  const unclosed = prepareSvgMarkup('<svg width="10" height="10"><rect/>');
  assert.equal(unclosed.ok, false);
  if (unclosed.ok) return;
  assert.match(unclosed.message, /closing/);
});
