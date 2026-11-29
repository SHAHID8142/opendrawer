// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared media plumbing: the self-hosted ffmpeg.wasm core, the format table and one runner
// that every media tool uses. The 31 MB core is fetched only when a tool actually runs.

export type MediaKind = 'audio' | 'video';

export interface MediaFormat {
  id: string;
  label: string;
  kind: MediaKind;
  extension: string;
  mime: string;
  /** ffmpeg output arguments before the file name. */
  args: string[];
}

/** Refuse files this large: ffmpeg.wasm copies the whole file into its own memory. */
export const MAX_MEDIA_BYTES = 100 * 1024 * 1024;
/** The core is 31 MB; the UI states this before the first run. */
export const CORE_BYTES = 32_232_419;

export const AUDIO_FORMATS: MediaFormat[] = [
  { id: 'mp3', label: 'MP3', kind: 'audio', extension: 'mp3', mime: 'audio/mpeg', args: ['-c:a', 'libmp3lame', '-b:a', '192k'] },
  { id: 'wav', label: 'WAV (PCM)', kind: 'audio', extension: 'wav', mime: 'audio/wav', args: ['-c:a', 'pcm_s16le'] },
  { id: 'm4a', label: 'M4A (AAC)', kind: 'audio', extension: 'm4a', mime: 'audio/mp4', args: ['-c:a', 'aac', '-b:a', '192k'] },
  { id: 'ogg', label: 'OGG (Vorbis)', kind: 'audio', extension: 'ogg', mime: 'audio/ogg', args: ['-c:a', 'libvorbis', '-q:a', '5'] },
];

export const VIDEO_FORMATS: MediaFormat[] = [
  {
    id: 'mp4',
    label: 'MP4 (H.264 + AAC)',
    kind: 'video',
    extension: 'mp4',
    mime: 'video/mp4',
    args: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k'],
  },
  {
    id: 'webm',
    label: 'WebM (VP9 + Opus)',
    kind: 'video',
    extension: 'webm',
    mime: 'video/webm',
    args: ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', '-row-mt', '0', '-c:a', 'libopus', '-b:a', '96k'],
  },
  { id: 'gif', label: 'GIF (animated)', kind: 'video', extension: 'gif', mime: 'image/gif', args: [] },
];

export const AUDIO_INPUTS = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac,.aiff,.amr,.wma';
export const VIDEO_INPUTS = 'video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v,.ogv';

export function formatById(id: string): MediaFormat | undefined {
  return [...AUDIO_FORMATS, ...VIDEO_FORMATS].find((format) => format.id === id);
}

export interface ProgressReport {
  /** 0–1 where ffmpeg can estimate it, otherwise null. */
  ratio: number | null;
  phase: 'loading' | 'running' | 'reading';
}

interface FfmpegApi {
  load: (config: { coreURL: string; wasmURL: string }) => Promise<boolean>;
  writeFile: (name: string, data: Uint8Array) => Promise<boolean>;
  exec: (args: string[]) => Promise<number>;
  readFile: (name: string) => Promise<Uint8Array | string>;
  deleteFile: (name: string) => Promise<boolean>;
  on: (event: 'progress', callback: (event: { progress: number; time: number }) => void) => void;
  off: (event: 'progress', callback: (event: { progress: number; time: number }) => void) => void;
}

let instance: FfmpegApi | null = null;
let loading: Promise<FfmpegApi> | null = null;

/** Loads the core once per page; later calls reuse the same instance. */
export async function loadFfmpeg(onPhase: (phase: ProgressReport['phase']) => void): Promise<FfmpegApi> {
  if (instance) return instance;
  if (!loading) {
    onPhase('loading');
    loading = (async () => {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const ffmpeg = new FFmpeg() as unknown as FfmpegApi;
      await ffmpeg.load({ coreURL: '/ffmpeg/ffmpeg-core.js', wasmURL: '/ffmpeg/ffmpeg-core.wasm' });
      instance = ffmpeg;
      return ffmpeg;
    })();
  }
  return loading;
}

export interface RunOptions {
  /** Extra ffmpeg arguments placed before the input. */
  inputArgs?: string[];
  /** Arguments that decide the output codec and quality. */
  outputArgs: string[];
  inputName: string;
  outputName: string;
  /** Duration in seconds, for a percentage when ffmpeg reports only time. */
  durationSeconds?: number;
}

export type RunResult = { ok: true; bytes: Uint8Array } | { ok: false; message: string };

export interface FfmpegStep {
  /** Arguments placed after the input, ending before the output file name. */
  args: string[];
  outputName: string;
}

export interface StepsOptions {
  /** Extra ffmpeg arguments placed before the input. */
  inputArgs?: string[];
  inputName: string;
  /** Run in order; only the last step's output is returned. */
  steps: FfmpegStep[];
  /** Duration in seconds, for a percentage when ffmpeg reports only time. */
  durationSeconds?: number;
}

/** Runs a sequence of ffmpeg commands on one input and returns the final file. */
export async function runFfmpegSteps(
  input: Uint8Array,
  options: StepsOptions,
  onProgress: (report: ProgressReport) => void,
): Promise<RunResult> {
  let ffmpeg: FfmpegApi;
  try {
    ffmpeg = await loadFfmpeg((phase) => onProgress({ ratio: null, phase }));
  } catch {
    return { ok: false, message: 'The media engine could not be downloaded. Check your connection and try again.' };
  }

  const listener = (event: { progress: number; time: number }): void => {
    const ratio =
      options.durationSeconds && options.durationSeconds > 0
        ? Math.min(1, event.time / 1_000_000 / options.durationSeconds)
        : Number.isFinite(event.progress)
          ? Math.min(1, Math.max(0, event.progress))
          : null;
    onProgress({ ratio, phase: 'running' });
  };
  // Private listeners keep parallel tools from reading each other's progress.
  const target = ffmpeg as unknown as { on: FfmpegApi['on']; off: FfmpegApi['off'] };
  target.on('progress', listener);

  const produced: string[] = [];
  try {
    await ffmpeg.writeFile(options.inputName, input);
    for (const step of options.steps) {
      produced.push(step.outputName);
      const code = await ffmpeg.exec([...(options.inputArgs ?? []), '-i', options.inputName, ...step.args, step.outputName]);
      if (code !== 0) {
        return { ok: false, message: 'That file could not be converted. It may use a codec this build does not include.' };
      }
    }
    onProgress({ ratio: null, phase: 'reading' });
    const output = await ffmpeg.readFile(options.steps.at(-1)?.outputName ?? 'out');
    const bytes = typeof output === 'string' ? new TextEncoder().encode(output) : output;
    if (bytes.length === 0) return { ok: false, message: 'The conversion produced an empty file.' };
    return { ok: true, bytes };
  } catch {
    return { ok: false, message: 'The conversion stopped before it finished. Try a shorter clip or a different format.' };
  } finally {
    target.off('progress', listener);
    void ffmpeg.deleteFile(options.inputName).catch(() => undefined);
    for (const name of produced) void ffmpeg.deleteFile(name).catch(() => undefined);
  }
}

/** Runs one ffmpeg command and returns the output file, cleaning up both temp files. */
export async function runFfmpeg(
  input: Uint8Array,
  options: RunOptions,
  onProgress: (report: ProgressReport) => void,
): Promise<RunResult> {
  return runFfmpegSteps(
    input,
    {
      inputArgs: options.inputArgs,
      inputName: options.inputName,
      durationSeconds: options.durationSeconds,
      steps: [{ args: options.outputArgs, outputName: options.outputName }],
    },
    onProgress,
  );
}

/** Base name without the extension, for the download name. */
export function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '') || 'media';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
