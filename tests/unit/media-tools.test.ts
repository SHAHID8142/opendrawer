// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the media helpers that decide what ffmpeg is asked to do, without loading the
// 32 MB engine. The engine itself is covered by the browser gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { baseName, formatById, MAX_MEDIA_BYTES } from '../../src/lib/media.ts';
import { formatTimecode, parseTimecode, trimArguments, validateTrim } from '../../src/tools/trim-media/engine.ts';
import { audioFormat, extractArguments } from '../../src/tools/extract-audio/engine.ts';
import { gifFilters, validateGif } from '../../src/tools/video-to-gif/engine.ts';

test('timecodes parse as m:ss, h:mm:ss and plain seconds', () => {
  assert.equal(parseTimecode('0:30'), 30);
  assert.equal(parseTimecode('1:05.5'), 65.5);
  assert.equal(parseTimecode('1:00:00'), 3600);
  assert.equal(parseTimecode('75'), 75);
  assert.equal(parseTimecode('1:2:3:4'), null);
  assert.equal(parseTimecode('abc'), null);
  assert.equal(parseTimecode(''), null);
});

test('timecodes format back without losing the tenths', () => {
  assert.equal(formatTimecode(83.4), '1:23.4');
  assert.equal(formatTimecode(59), '0:59');
  assert.equal(formatTimecode(-1), '0:00');
});

test('the trim command seeks before the input and limits the output', () => {
  const args = trimArguments({ start: 5, end: 12.5, copy: true });
  assert.deepEqual(args.inputArgs.slice(-2), ['-ss', '5.000']);
  assert.deepEqual(args.outputArgs, ['-t', '7.500', '-c', 'copy', '-avoid_negative_ts', 'make_zero']);
  const encode = trimArguments({ start: 0, end: 2, copy: false });
  assert.ok(encode.outputArgs.includes('libx264'));
});

test('trim validation refuses empty and inverted ranges', () => {
  assert.equal(validateTrim({ start: 0, end: 5, copy: false }), null);
  assert.equal(validateTrim({ start: 5, end: 5, copy: false })?.code, 'RANGE');
  assert.equal(validateTrim({ start: 9, end: 5, copy: false })?.code, 'RANGE');
  assert.equal(validateTrim({ start: -1, end: 5, copy: false })?.code, 'RANGE');
});

test('audio extraction drops the picture and picks the codec', () => {
  const mp3 = audioFormat('mp3');
  assert.ok(mp3);
  assert.deepEqual(extractArguments(mp3), ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k']);
  assert.equal(audioFormat('mp4'), undefined);
});

test('GIF filters scale, set the frame rate and apply the palette', () => {
  const { palette, render } = gifFilters({ fps: 12, width: 480 });
  assert.match(palette, /^fps=12,scale=480:-1:flags=lanczos,palettegen/);
  assert.match(render, /\[x\]\[1:v\]paletteuse/);
});

test('GIF options are bounded', () => {
  assert.equal(validateGif({ fps: 12, width: 480 }), null);
  assert.ok(validateGif({ fps: 2, width: 480 }));
  assert.ok(validateGif({ fps: 12, width: 20 }));
  assert.ok(validateGif({ fps: 12, width: 2000 }));
});

test('format lookup and file naming behave', () => {
  assert.equal(formatById('webm')?.extension, 'webm');
  assert.equal(formatById('gif')?.kind, 'video');
  assert.equal(formatById('nope'), undefined);
  assert.equal(baseName('holiday clip.mov'), 'holiday clip');
  assert.equal(baseName('noextension'), 'noextension');
  assert.equal(MAX_MEDIA_BYTES, 104857600);
});
