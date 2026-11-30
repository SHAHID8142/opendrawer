// SPDX-License-Identifier: AGPL-3.0-or-later
// The metadata reader and stripper are tested on hand-built JPEG and PNG containers, because the
// point is that the picture bytes survive untouched while the metadata segments disappear.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isJpeg, isPng, readMetadata, stripMetadata } from '../../src/tools/image-metadata/metadata.ts';

/** A JPEG with one APP1 EXIF block (make, model, GPS flag) then a short scan. */
function jpegWithExif(): Uint8Array {
  const tiff = [
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // "MM", 42, IFD0 at 8
    0x00, 0x03, // three entries
    0x01, 0x0f, 0x00, 0x02, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x32, // Make → offset 50
    0x01, 0x10, 0x00, 0x02, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x38, // Model → offset 56
    0x88, 0x25, 0x00, 0x04, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x3e, // GPS IFD at 62
    0x00, 0x00, 0x00, 0x00, // next IFD
    0x41, 0x63, 0x6d, 0x65, 0x00, 0x00, // "Acme\0\0"
    0x58, 0x31, 0x00, 0x00, 0x00, 0x00, // "X1\0\0\0\0"
    0x00, 0x01, // GPS: one entry
    0x00, 0x01, 0x00, 0x02, 0x00, 0x00, 0x00, 0x02, 0x4e, 0x00, 0x00, 0x00, // ref "N"
    0x00, 0x00, 0x00, 0x00,
  ];
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const length = payload.length + 2;
  const scan = [0xff, 0xda, 0x00, 0x04, 0x11, 0x22, 0x33, 0xff, 0xd9];
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe1, (length >> 8) & 0xff, length & 0xff, ...payload,
    0xff, 0xfe, 0x00, 0x08, 0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x21, // comment "hello!"
    ...scan,
  ]);
}

function pngWithText(): Uint8Array {
  const chunk = (type: string, data: number[]): number[] => {
    const body = [...type].map((char) => char.charCodeAt(0)).concat(data);
    const length = data.length;
    return [(length >> 24) & 0xff, (length >> 16) & 0xff, (length >> 8) & 0xff, length & 0xff, ...body, 0, 0, 0, 0];
  };
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', [0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0]),
    ...chunk('tEXt', [...'Author\0Ada'].map((char) => char.charCodeAt(0))),
    ...chunk('IDAT', [1, 2, 3, 4]),
    ...chunk('IEND', []),
  ]);
}

test('finds the EXIF tags a camera writes', () => {
  const report = readMetadata(jpegWithExif());
  assert.ok(report);
  assert.equal(report?.kind, 'jpeg');
  const labels = report?.tags.map((tag) => tag.label) ?? [];
  assert.ok(labels.includes('Camera make'));
  assert.ok(labels.includes('Camera model'));
  assert.ok(labels.some((label) => label.startsWith('GPS:')));
  assert.equal(report?.tags.find((tag) => tag.label === 'Camera make')?.value, 'Acme');
  assert.equal(report?.hasLocation, true);
});

test('stripping a JPEG removes EXIF and comments but leaves the scan byte-identical', () => {
  const original = jpegWithExif();
  const result = stripMetadata(original);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.removed >= 2, true);
  assert.equal(isJpeg(result.bytes), true);
  assert.equal(readMetadata(result.bytes)?.tags.length, 0);
  // The scan and the end marker must survive exactly, or the picture is broken.
  const tail = (bytes: Uint8Array) => [...bytes.subarray(bytes.length - 9)].join(',');
  assert.equal(tail(result.bytes), tail(original));
  assert.ok(result.bytes.length < original.length);
});

test('reading a PNG finds its text chunks, and stripping removes them', () => {
  const original = pngWithText();
  const report = readMetadata(original);
  assert.equal(report?.kind, 'png');
  assert.equal(isPng(original), true);
  assert.ok(report?.tags.some((tag) => tag.label === 'Author' && tag.value === 'Ada'));
  assert.ok(report?.removable.includes('tEXt chunk'));

  const result = stripMetadata(original);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(readMetadata(result.bytes)?.tags.length, 0);
  // The image data chunk must be untouched.
  assert.ok(result.bytes.length < original.length);
  assert.equal(result.bytes[0], 0x89);
  const kept = (bytes: Uint8Array, marker: string) =>
    new TextDecoder('latin1').decode(bytes).includes(marker);
  assert.equal(kept(result.bytes, 'IDAT'), true);
  assert.equal(kept(result.bytes, 'tEXt'), false);
});

test('a file that is neither format is refused, not guessed at', () => {
  const result = stripMetadata(new TextEncoder().encode('not an image'));
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /JPEG or PNG/);
  assert.equal(readMetadata(new TextEncoder().encode('nope')), null);
});

test('a truncated JPEG does not throw while being read', () => {
  const cut = jpegWithExif().subarray(0, 30);
  const report = readMetadata(cut);
  assert.equal(report?.kind, 'jpeg');
});
