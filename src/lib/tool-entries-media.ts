// SPDX-License-Identifier: AGPL-3.0-or-later
// Audio and video tools. They share the self-hosted ffmpeg.wasm engine in src/lib/media.ts.

import type { ToolEntry } from './tools';

export const audioTools: ToolEntry[] = [
  {
    id: 'convert-media',
    name: 'Media converter',
    category: 'Audio & video',
    group: 'Convert',
    accent: 'audio',
    short: 'MP3, WAV, MP4, WebM.',
    blurb:
      'Re-encode audio or video between common formats with ffmpeg running in your browser, one file at a time.',
  },
  {
    id: 'trim-media',
    name: 'Trim media',
    category: 'Audio & video',
    group: 'Edit',
    accent: 'audio',
    short: 'Cut a section out of a clip.',
    blurb: 'Cut the start and end off an audio or video file, either instantly by stream copy or exactly by re-encoding.',
  },
  {
    id: 'extract-audio',
    name: 'Extract audio',
    category: 'Audio & video',
    group: 'Convert',
    accent: 'audio',
    short: 'Video sound to MP3, WAV, M4A.',
    blurb: 'Take the sound track out of a video and save it as MP3, WAV, M4A or OGG, entirely on your device.',
  },
  {
    id: 'video-to-gif',
    name: 'Video to GIF',
    category: 'Audio & video',
    group: 'Convert',
    accent: 'audio',
    short: 'Two-pass palette GIFs.',
    blurb: 'Turn a clip into an animated GIF with a two-pass palette for clean colours, at the frame rate and width you choose.',
  },
  {
    id: 'compress-media',
    name: 'Compress video & audio',
    category: 'Audio & video',
    group: 'Optimise & secure',
    accent: 'audio',
    short: 'A target size, or 720p/480p.',
    blurb: 'Shrink a video to a file size or a height, or an audio file to a bitrate, with the encoder running in your browser.',
  },
];
