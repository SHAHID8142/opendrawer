// SPDX-License-Identifier: AGPL-3.0-or-later
// compress-media: the arithmetic that turns "make it 8 MB" into a bitrate ffmpeg can use, plus
// the argument shapes for resolution and audio. Pure, so the maths is unit-tested.

export type MediaKind = 'video' | 'audio';
export type VideoTarget = 'size' | '720p' | '480p' | '360p';
export type AudioTarget = 'size' | '128k' | '96k' | '64k';

export interface MediaFacts {
  kind: MediaKind;
  durationSeconds: number;
  width: number;
  height: number;
}

export interface CompressChoice {
  /** Target file size in megabytes, used by the "size" targets. */
  targetMb: number;
  videoTarget: VideoTarget;
  audioTarget: AudioTarget;
}

export type CompressError = { ok: false; message: string };

/** Below this there is nothing worth encoding: the container overhead dominates. */
export const MIN_VIDEO_KBPS = 80;
export const AUDIO_TRACK_KBPS = 96;

/** 8 bits per byte, 1024 kilobytes per megabyte; audio is reserved before video gets the rest. */
export function videoBitrateForSize(targetMb: number, durationSeconds: number): number {
  if (durationSeconds <= 0) return MIN_VIDEO_KBPS;
  const totalKbps = (targetMb * 1024 * 1024 * 8) / durationSeconds / 1000;
  return Math.max(MIN_VIDEO_KBPS, Math.round(totalKbps - AUDIO_TRACK_KBPS));
}

export function audioBitrateForSize(targetMb: number, durationSeconds: number): number {
  if (durationSeconds <= 0) return 64;
  const kbps = (targetMb * 1024 * 1024 * 8) / durationSeconds / 1000;
  return Math.max(32, Math.min(320, Math.round(kbps)));
}

/** Even dimensions: H.264 refuses an odd height, and -2 keeps the aspect ratio. */
export function scaleFilter(height: number): string {
  return `scale=-2:${height}:flags=lanczos`;
}

export function validateCompress(facts: MediaFacts, choice: CompressChoice): CompressError | null {
  const wantsSize = facts.kind === 'video' ? choice.videoTarget === 'size' : choice.audioTarget === 'size';
  // Only a size target needs the duration. A freshly recorded WebM often reports no duration
  // until it has been scanned end to end, and a height target does not care.
  if (wantsSize && (!Number.isFinite(facts.durationSeconds) || facts.durationSeconds <= 0)) {
    return { ok: false, message: 'That file reports no duration, so a size target cannot be worked out. Choose a height or bitrate instead.' };
  }
  if (wantsSize && (!Number.isFinite(choice.targetMb) || choice.targetMb <= 0)) {
    return { ok: false, message: 'Enter a target size in megabytes, for example 8.' };
  }
  if (facts.kind === 'video' && choice.videoTarget === 'size') {
    const kbps = videoBitrateForSize(choice.targetMb, facts.durationSeconds);
    if (kbps <= MIN_VIDEO_KBPS && facts.durationSeconds > 60) {
      return {
        ok: false,
        message: `That target is too small for ${Math.round(facts.durationSeconds)} seconds of video. Ask for more megabytes or shorten the clip first.`,
      };
    }
  }
  if (facts.kind === 'video' && choice.videoTarget !== 'size') {
    const wanted = Number(choice.videoTarget.replace('p', ''));
    if (facts.height > 0 && wanted >= facts.height) {
      return { ok: false, message: `That video is already ${facts.height} pixels high, so ${choice.videoTarget} would make it bigger, not smaller.` };
    }
  }
  return null;
}

/**
 * The container decides the encoder: H.264 cannot legally live in WebM, and VP9 in MP4 is poorly
 * supported. Both encoders are in the bundled core, so the choice costs nothing.
 */
function videoCodecArgs(extension: string): string[] {
  if (extension === 'webm') return ['-c:v', 'libvpx-vp9', '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1'];
  return ['-c:v', 'libx264', '-preset', 'veryfast'];
}

export interface FfmpegPlan {
  outputArgs: string[];
  /** What the user is promised, shown next to the button before anything runs. */
  summary: string;
}

export function compressPlan(facts: MediaFacts, choice: CompressChoice, extension: string): FfmpegPlan {
  if (facts.kind === 'audio') {
    const kbps = choice.audioTarget === 'size' ? audioBitrateForSize(choice.targetMb, facts.durationSeconds) : Number(choice.audioTarget.replace('k', ''));
    // The container picks the codec here too: AAC cannot live in an .mp3 file.
    const codec = extension === 'mp3' ? 'libmp3lame' : extension === 'webm' ? 'libopus' : 'aac';
    return {
      outputArgs: ['-vn', '-c:a', codec, '-b:a', `${kbps}k`],
      summary: `Audio at about ${kbps} kbps${choice.audioTarget === 'size' ? ` to land near ${choice.targetMb} MB` : ''}.`,
    };
  }

  if (choice.videoTarget === 'size') {
    const kbps = videoBitrateForSize(choice.targetMb, facts.durationSeconds);
    return {
      outputArgs: [
        ...videoCodecArgs(extension),
        '-b:v', `${kbps}k`, '-maxrate', `${Math.round(kbps * 1.4)}k`,
        '-bufsize', `${Math.round(kbps * 2)}k`, '-vf', scaleFilter(Math.min(1080, facts.height || 720)),
        '-c:a', extension === 'webm' ? 'libopus' : 'aac', '-b:a', `${AUDIO_TRACK_KBPS}k`,
      ],
      summary: `Video at about ${kbps} kbps, capped at ${Math.min(1080, facts.height || 720)}p, to land near ${choice.targetMb} MB.`,
    };
  }

  const height = Number(choice.videoTarget.replace('p', ''));
  return {
    outputArgs: [
      ...videoCodecArgs(extension),
      '-crf', extension === 'webm' ? '34' : '23', '-vf', scaleFilter(height),
      '-c:a', extension === 'webm' ? 'libopus' : 'aac', '-b:a', `${AUDIO_TRACK_KBPS}k`,
    ],
    summary: `Video re-encoded at ${height}p with quality 23, audio at ${AUDIO_TRACK_KBPS} kbps.`,
  };
}
