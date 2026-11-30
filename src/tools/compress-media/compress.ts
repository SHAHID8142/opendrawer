// SPDX-License-Identifier: AGPL-3.0-or-later
// compress-media: shrink a video to a size or a height, or an audio file to a bitrate. The
// engine is the shared self-hosted ffmpeg; this module only builds the command and probes facts.

import { baseName, MAX_MEDIA_BYTES, runFfmpeg, type ProgressReport } from '../../lib/media.ts';
import { compressPlan, validateCompress, type CompressChoice, type MediaFacts } from './engine.ts';

export type CompressResult = { ok: true; bytes: Uint8Array; name: string; summary: string } | { ok: false; message: string };

/** Reads duration and frame size from the browser's own decoder: no probe library needed. */
export async function probeMedia(file: File): Promise<MediaFacts | null> {
  const url = URL.createObjectURL(file);
  const element = document.createElement(file.type.startsWith('audio/') ? 'audio' : 'video');
  try {
    element.src = url;
    element.preload = 'metadata';
    const loaded = new Promise<void>((resolve, reject) => {
      element.addEventListener('loadedmetadata', () => resolve(), { once: true });
      element.addEventListener('error', () => reject(new Error('metadata failed')), { once: true });
    });
    await loaded;
    const isVideo = element instanceof HTMLVideoElement && element.videoWidth > 0;
    return {
      kind: isVideo ? 'video' : 'audio',
      durationSeconds: Number.isFinite(element.duration) ? element.duration : 0,
      width: element instanceof HTMLVideoElement ? element.videoWidth : 0,
      height: element instanceof HTMLVideoElement ? element.videoHeight : 0,
    };
  } catch {
    return null;
  } finally {
    element.src = '';
    URL.revokeObjectURL(url);
  }
}

/** The container decides the encoder: WebM takes VP9, everything else H.264 in MP4. */
export function outputExtension(file: File): string {
  if (/webm/i.test(file.name) || file.type.includes('webm')) return 'webm';
  if (/\.(m4a|aac)$/i.test(file.name)) return 'm4a';
  if (/\.(mp3|wav|ogg|opus|flac)$/i.test(file.name) || file.type.startsWith('audio/')) return 'mp3';
  return 'mp4';
}

export async function compressMedia(
  file: File,
  facts: MediaFacts,
  choice: CompressChoice,
  onProgress: (report: ProgressReport) => void,
): Promise<CompressResult> {
  if (file.size > MAX_MEDIA_BYTES) {
    return { ok: false, message: `That file is ${Math.round(file.size / 1024 / 1024)} MB. The engine handles up to 100 MB.` };
  }
  const invalid = validateCompress(facts, choice);
  if (invalid) return invalid;

  const extension = outputExtension(file);
  const plan = compressPlan(facts, choice, extension);
  const outputName = `out.${extension}`;
  const result = await runFfmpeg(
    new Uint8Array(await file.arrayBuffer()),
    {
      inputName: `in.${file.name.split('.').pop() ?? 'mp4'}`,
      outputName,
      durationSeconds: facts.durationSeconds,
      outputArgs: plan.outputArgs,
    },
    onProgress,
  );
  if (!result.ok) return { ok: false, message: result.message };
  return {
    ok: true,
    bytes: result.bytes,
    name: `${baseName(file.name)}-compressed.${extension}`,
    summary: plan.summary,
  };
}
