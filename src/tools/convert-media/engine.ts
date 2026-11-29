// SPDX-License-Identifier: AGPL-3.0-or-later
// convert-media: re-encodes audio or video with the self-hosted ffmpeg build. One file at
// a time keeps the 32 MB engine's memory use predictable on a phone.

import {
  baseName,
  formatById,
  MAX_MEDIA_BYTES,
  runFfmpeg,
  type MediaFormat,
  type ProgressReport,
} from '../../lib/media.ts';

export interface MediaInput {
  name: string;
  bytes: Uint8Array;
}

export interface ConvertResult {
  ok: true;
  bytes: Uint8Array;
  extension: string;
  mime: string;
  name: string;
}

export type MediaError =
  | { ok: false; code: 'TOO_LARGE' | 'NO_FORMAT' | 'GIF' | 'FAILED'; message: string };

/** GIF output needs a two-pass palette, so it lives in video-to-gif instead. */
export async function convertMedia(
  input: MediaInput,
  formatId: string,
  onProgress: (report: ProgressReport) => void,
): Promise<ConvertResult | MediaError> {
  const format: MediaFormat | undefined = formatById(formatId);
  if (!format) return { ok: false, code: 'NO_FORMAT', message: 'Choose a format first.' };
  if (format.id === 'gif') {
    return { ok: false, code: 'GIF', message: 'Animated GIFs are made with the video-to-GIF tool.' };
  }
  if (input.bytes.length > MAX_MEDIA_BYTES) {
    return {
      ok: false,
      code: 'TOO_LARGE',
      message: 'That file is over 100 MB. This engine copies the whole file into memory, so smaller clips only for now.',
    };
  }

  const result = await runFfmpeg(
    input.bytes,
    {
      inputArgs: ['-hide_banner', '-loglevel', 'error'],
      outputArgs: format.args,
      inputName: `input.${guessExtension(input.name)}`,
      outputName: `output.${format.extension}`,
    },
    onProgress,
  );
  if (!result.ok) return { ok: false, code: 'FAILED', message: result.message };

  return {
    ok: true,
    bytes: result.bytes,
    extension: format.extension,
    mime: format.mime,
    name: `${baseName(input.name)}.${format.extension}`,
  };
}

/** ffmpeg sniffs the container, so this only needs to be plausible, not exact. */
function guessExtension(name: string): string {
  const match = /\.([a-z0-9]{1,5})$/i.exec(name);
  return (match?.[1] ?? 'bin').toLowerCase();
}
