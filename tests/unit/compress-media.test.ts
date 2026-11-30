// SPDX-License-Identifier: AGPL-3.0-or-later
// The bitrate arithmetic and the argument shapes are what decide whether a phone video lands at
// the size the user asked for, so they are tested directly.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  audioBitrateForSize,
  compressPlan,
  MIN_VIDEO_KBPS,
  scaleFilter,
  validateCompress,
  videoBitrateForSize,
} from '../../src/tools/compress-media/engine.ts';

const video = { kind: 'video' as const, durationSeconds: 60, width: 1920, height: 1080 };
const audio = { kind: 'audio' as const, durationSeconds: 180, width: 0, height: 0 };

test('a size target leaves room for the audio track', () => {
  // 8 MB over 60 s is ~1118 kbps in total, minus 96 kbps of audio.
  const kbps = videoBitrateForSize(8, 60);
  assert.equal(kbps, 1022);
  const totalKbps = (8 * 1024 * 1024 * 8) / 60 / 1000;
  assert.ok(kbps + 96 <= totalKbps);
});

test('an impossible target clamps instead of producing a negative bitrate', () => {
  assert.equal(videoBitrateForSize(0.1, 600), MIN_VIDEO_KBPS);
  assert.equal(videoBitrateForSize(8, 0), MIN_VIDEO_KBPS);
});

test('audio bitrates stay inside what an encoder accepts', () => {
  assert.equal(audioBitrateForSize(1, 60), 140);
  assert.equal(audioBitrateForSize(0.1, 600), 32);
  assert.equal(audioBitrateForSize(200, 60), 320);
});

test('the scale filter keeps the aspect ratio and never asks for an odd width', () => {
  assert.equal(scaleFilter(720), 'scale=-2:720:flags=lanczos');
});

test('validation refuses nonsense instead of encoding it', () => {
  assert.equal(validateCompress(video, { targetMb: 8, videoTarget: 'size', audioTarget: '128k' }), null);
  assert.match(
    validateCompress({ ...video, durationSeconds: 0 }, { targetMb: 8, videoTarget: 'size', audioTarget: '128k' })?.message ?? '',
    /reports no duration/,
  );
  // A height target does not need a duration: recorded WebM files often report none.
  assert.equal(validateCompress({ ...video, durationSeconds: 0 }, { targetMb: 8, videoTarget: '480p', audioTarget: '128k' }), null);
  assert.ok(validateCompress(video, { targetMb: 0, videoTarget: 'size', audioTarget: '128k' }));
  assert.ok(validateCompress({ ...video, durationSeconds: 600 }, { targetMb: 1, videoTarget: 'size', audioTarget: '128k' }));
  // 1080p cannot be "shrunk" to 720p twice over: asking for a taller frame is refused.
  assert.ok(validateCompress({ ...video, height: 480 }, { targetMb: 8, videoTarget: '720p', audioTarget: '128k' }));
  assert.equal(validateCompress({ ...video, height: 2160 }, { targetMb: 8, videoTarget: '720p', audioTarget: '128k' }), null);
});

test('the video plan uses H.264, an audio track and the chosen height', () => {
  const plan = compressPlan(video, { targetMb: 8, videoTarget: 'size', audioTarget: '128k' }, 'mp4');
  assert.ok(plan.outputArgs.includes('libx264'));
  assert.ok(plan.outputArgs.includes('-b:v'));
  assert.ok(plan.outputArgs.includes('scale=-2:1080:flags=lanczos'));
  assert.ok(plan.outputArgs.includes('aac'));
  assert.ok(plan.summary.includes('1022 kbps'));

  const small = compressPlan(video, { targetMb: 8, videoTarget: '480p', audioTarget: '128k' }, 'mp4');
  assert.ok(small.outputArgs.includes('scale=-2:480:flags=lanczos'));
  assert.ok(small.outputArgs.includes('23'));
  assert.equal(small.outputArgs.includes('-b:v'), false);

  // H.264 cannot live in a WebM container, so the encoder follows the container it is writing.
  const webm = compressPlan(video, { targetMb: 8, videoTarget: '480p', audioTarget: '128k' }, 'webm');
  assert.ok(webm.outputArgs.includes('libvpx-vp9'));
  assert.equal(webm.outputArgs.includes('libx264'), false);
  assert.ok(webm.outputArgs.includes('libopus'));
});

test('the audio plan drops the video stream entirely', () => {
  const plan = compressPlan(audio, { targetMb: 8, videoTarget: 'size', audioTarget: '128k' }, 'mp3');
  assert.deepEqual(plan.outputArgs, ['-vn', '-c:a', 'libmp3lame', '-b:a', '128k']);
  assert.equal(compressPlan(audio, { targetMb: 2, videoTarget: 'size', audioTarget: 'size' }, 'm4a').summary.includes('3 MB'), false);
});
