// SPDX-License-Identifier: AGPL-3.0-or-later
// trim-media: cuts a section out of an audio or video file. Pure helpers build the ffmpeg
// arguments, so the time parsing is unit-tested without touching the engine.

import { baseName, MAX_MEDIA_BYTES, runFfmpeg, type ProgressReport } from '../../lib/media.ts';

export interface TrimOptions {
  /** Start offset in seconds. */
  start: number;
  /** End offset in seconds; must be greater than start. */
  end: number;
  /** Stream copy: fast and lossless, but the cut lands on the nearest keyframe. */
  copy: boolean;
}

export type TrimError = { ok: false; code: 'RANGE' | 'TOO_LARGE' | 'FAILED'; message: string };
export type TrimResult = { ok: true; bytes: Uint8Array; name: string; seconds: number } | TrimError;

/** "1:05", "1:05.5", "75" and "0:00:12" all mean seconds. Returns null for anything else. */
export function parseTimecode(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const parts = trimmed.split(':');
  if (parts.length > 3) return null;
  let seconds = 0;
  for (const part of parts) {
    if (!/^\d+(?:\.\d+)?$/.test(part)) return null;
    seconds = seconds * 60 + Number(part);
  }
  return Number.isFinite(seconds) ? seconds : null;
}

/** "83.4" becomes "1:23.4". */
export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const rest = seconds - whole;
  const minutes = Math.floor(whole / 60);
  const remainder = whole % 60;
  const fraction = rest > 0 ? `.${Math.round(rest * 10)}` : '';
  return `${minutes}:${String(remainder).padStart(2, '0')}${fraction}`;
}

export function validateTrim(options: TrimOptions): TrimError | null {
  if (!Number.isFinite(options.start) || options.start < 0) {
    return { ok: false, code: 'RANGE', message: 'The start time must be zero or more.' };
  }
  if (!Number.isFinite(options.end) || options.end <= options.start) {
    return { ok: false, code: 'RANGE', message: 'The end time must be later than the start time.' };
  }
  return null;
}

/**
 * The two halves of the ffmpeg command: seeking before -i is fast, then -t limits the output
 * to the chosen length.
 */
export function trimArguments(options: TrimOptions): { inputArgs: string[]; outputArgs: string[] } {
  const duration = (options.end - options.start).toFixed(3);
  const codec = options.copy
    ? ['-c', 'copy']
    : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-b:a', '160k'];
  return {
    inputArgs: ['-hide_banner', '-loglevel', 'error', '-ss', options.start.toFixed(3)],
    outputArgs: ['-t', duration, ...codec, '-avoid_negative_ts', 'make_zero'],
  };
}

export async function trimMedia(
  input: { name: string; bytes: Uint8Array },
  options: TrimOptions,
  onProgress: (report: ProgressReport) => void,
): Promise<TrimResult> {
  const invalid = validateTrim(options);
  if (invalid) return invalid;
  if (input.bytes.length > MAX_MEDIA_BYTES) {
    return { ok: false, code: 'TOO_LARGE', message: 'That file is over 100 MB. Trim smaller clips for now.' };
  }
  const extension = /\.([a-z0-9]{1,5})$/i.exec(input.name)?.[1]?.toLowerCase() ?? 'mp4';
  const outputName = `trimmed.${extension}`;
  const args = trimArguments(options);

  const result = await runFfmpeg(
    input.bytes,
    {
      inputArgs: args.inputArgs,
      outputArgs: args.outputArgs,
      inputName: `input.${extension}`,
      outputName,
      durationSeconds: options.end - options.start,
    },
    onProgress,
  );
  if (!result.ok) return { ok: false, code: 'FAILED', message: result.message };
  return { ok: true, bytes: result.bytes, name: `${baseName(input.name)}-trimmed.${extension}`, seconds: options.end - options.start };
}
