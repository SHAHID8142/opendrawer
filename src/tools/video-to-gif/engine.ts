// SPDX-License-Identifier: AGPL-3.0-or-later
// video-to-gif: a two-pass palette conversion (palettegen then paletteuse) so the colours
// do not turn into mud. One frame rate and one width, both chosen by the user.

import { baseName, MAX_MEDIA_BYTES, runFfmpegSteps, type ProgressReport } from '../../lib/media.ts';

export interface GifOptions {
  /** Frames per second, 5–30. */
  fps: number;
  /** Output width in pixels; height follows the aspect ratio. */
  width: number;
}

export type GifResult = { ok: true; bytes: Uint8Array; name: string } | { ok: false; message: string };

export function validateGif(options: GifOptions): string | null {
  if (!Number.isFinite(options.fps) || options.fps < 5 || options.fps > 30) return 'Choose 5 to 30 frames per second.';
  if (!Number.isFinite(options.width) || options.width < 64 || options.width > 960) return 'Choose a width from 64 to 960 pixels.';
  return null;
}

/** First pass builds an optimal 256-colour palette; second pass applies it. */
export function gifFilters(options: GifOptions): { palette: string; render: string } {
  const chain = `fps=${Math.round(options.fps)},scale=${Math.round(options.width)}:-1:flags=lanczos`;
  return {
    palette: `${chain},palettegen=stats_mode=diff`,
    render: `${chain}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3`,
  };
}

export async function videoToGif(
  input: { name: string; bytes: Uint8Array },
  options: GifOptions,
  onProgress: (report: ProgressReport) => void,
): Promise<GifResult> {
  const invalid = validateGif(options);
  if (invalid) return { ok: false, message: invalid };
  if (input.bytes.length > MAX_MEDIA_BYTES) {
    return { ok: false, message: 'That video is over 100 MB. Make GIFs from shorter clips for now.' };
  }
  const filters = gifFilters(options);
  const extension = /\.([a-z0-9]{1,5})$/i.exec(input.name)?.[1]?.toLowerCase() ?? 'mp4';

  // Pass two reads palette.png as its second input, so it must exist in the engine's file
  // system before it starts — which is why both passes run through runFfmpegSteps.
  const result = await runFfmpegSteps(
    input.bytes,
    {
      inputArgs: ['-hide_banner', '-loglevel', 'error'],
      inputName: `input.${extension}`,
      steps: [
        { args: ['-vf', filters.palette, '-y'], outputName: 'palette.png' },
        { args: ['-i', 'palette.png', '-lavfi', filters.render, '-loop', '0'], outputName: 'out.gif' },
      ],
    },
    onProgress,
  );

  if (!result.ok) {
    if (result.message.startsWith('The media engine')) return { ok: false, message: result.message };
    return { ok: false, message: 'The GIF could not be rendered. Try a shorter clip, a lower frame rate or a smaller width.' };
  }
  return { ok: true, bytes: result.bytes, name: `${baseName(input.name)}.gif` };
}
