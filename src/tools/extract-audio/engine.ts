// SPDX-License-Identifier: AGPL-3.0-or-later
// extract-audio: pulls the sound track out of a video (or rewrites an audio file) in the
// chosen format. `-vn` drops the picture, which is the whole job.

import { AUDIO_FORMATS, baseName, MAX_MEDIA_BYTES, runFfmpeg, type MediaFormat, type ProgressReport } from '../../lib/media.ts';

export type AudioResult =
  | { ok: true; bytes: Uint8Array; name: string; mime: string; formatId: string }
  | { ok: false; message: string };

export function audioFormat(formatId: string): MediaFormat | undefined {
  return AUDIO_FORMATS.find((format) => format.id === formatId);
}

/** ffmpeg arguments that keep only the audio and encode it in the chosen format. */
export function extractArguments(format: MediaFormat): string[] {
  return ['-vn', ...format.args];
}

export async function extractAudio(
  input: { name: string; bytes: Uint8Array },
  formatId: string,
  onProgress: (report: ProgressReport) => void,
): Promise<AudioResult> {
  const format = audioFormat(formatId);
  if (!format) return { ok: false, message: 'Choose an audio format first.' };
  if (input.bytes.length > MAX_MEDIA_BYTES) {
    return { ok: false, message: 'That file is over 100 MB. Extract audio from smaller clips for now.' };
  }

  const extension = /\.([a-z0-9]{1,5})$/i.exec(input.name)?.[1]?.toLowerCase() ?? 'mp4';
  const outputName = `audio.${format.extension}`;
  const result = await runFfmpeg(
    input.bytes,
    {
      inputArgs: ['-hide_banner', '-loglevel', 'error'],
      outputArgs: extractArguments(format),
      inputName: `input.${extension}`,
      outputName,
    },
    onProgress,
  );
  if (!result.ok) {
    return {
      ok: false,
      message: result.message === 'That file could not be converted. It may use a codec this build does not include.'
        ? 'No audio track was found, or the sound uses a codec this build does not include.'
        : result.message,
    };
  }
  return {
    ok: true,
    bytes: result.bytes,
    name: `${baseName(input.name)}-audio.${format.extension}`,
    mime: format.mime,
    formatId: format.id,
  };
}
