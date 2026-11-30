// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for compress-media: probe the file, choose a target, then let the self-hosted engine work.
import { useEffect, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { formatTimecode } from '../trim-media/engine';
import { compressMedia, probeMedia, outputExtension } from './compress';
import type { AudioTarget, MediaFacts, VideoTarget } from './engine';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [facts, setFacts] = useState<MediaFacts | null>(null);
  const [videoTarget, setVideoTarget] = useState<VideoTarget>('size');
  const [audioTarget, setAudioTarget] = useState<AudioTarget>('size');
  const [targetMb, setTargetMb] = useState(8);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ ratio: number | null; note: string }>({ ratio: null, note: '' });
  const [out, setOut] = useState<{ bytes: Uint8Array; name: string; summary: string } | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function load(chosen: File) {
    setError('');
    setOut(null);
    setFile(chosen);
    setFacts(null);
    const probed = await probeMedia(chosen);
    if (!probed) {
      setError('That file could not be read as audio or video. Try MP4, WebM, MOV, MP3, WAV or M4A.');
      return;
    }
    setFacts(probed);
  }

  async function run() {
    if (!file || !facts) return;
    setBusy(true);
    setError('');
    setOut(null);
    setProgress({ ratio: 0, note: 'Starting the engine…' });
    try {
      const result = await compressMedia(file, facts, { targetMb, videoTarget, audioTarget }, (report) => {
        setProgress({
          ratio: report.ratio,
          note: report.phase === 'loading' ? 'Downloading the engine (first run only)…' : report.phase === 'reading' ? 'Reading the result…' : 'Compressing…',
        });
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOut({ bytes: result.bytes, name: result.name, summary: result.summary });
    } catch {
      setError('The compression failed. Try a shorter clip or a larger target.');
    } finally {
      setBusy(false);
      setProgress({ ratio: null, note: '' });
    }
  }

  const isVideo = facts?.kind !== 'audio';

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="compress-media-file">
            Choose a video or audio file
          </label>
          <input
            id="compress-media-file"
            className="input"
            type="file"
            accept="video/*,audio/*,.mp4,.webm,.mov,.m4v,.mp3,.wav,.m4a,.ogg"
            disabled={!ready || busy}
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              if (chosen) void load(chosen);
              else {
                setFile(null);
                setFacts(null);
                setOut(null);
                setError('');
              }
            }}
          />
          {file && facts && (
            <p className="field__hint">
              {file.name} · {formatBytes(file.size)} · {formatTimecode(facts.durationSeconds)}
              {isVideo && facts.height > 0 ? ` · ${facts.width}×${facts.height}` : ' · audio only'}
            </p>
          )}
        </div>

        {facts && (
          <div className="field-row">
            <div className="field">
              <label className="field__label" htmlFor="compress-media-target">
                {isVideo ? 'Target' : 'Audio bitrate'}
              </label>
              {isVideo ? (
                <select id="compress-media-target" className="select" value={videoTarget} onChange={(event) => setVideoTarget(event.target.value as VideoTarget)}>
                  <option value="size">A file size</option>
                  <option value="720p">720p (HD)</option>
                  <option value="480p">480p</option>
                  <option value="360p">360p (small)</option>
                </select>
              ) : (
                <select id="compress-media-target" className="select" value={audioTarget} onChange={(event) => setAudioTarget(event.target.value as AudioTarget)}>
                  <option value="size">A file size</option>
                  <option value="128k">128 kbps</option>
                  <option value="96k">96 kbps</option>
                  <option value="64k">64 kbps (speech)</option>
                </select>
              )}
            </div>
            {((isVideo && videoTarget === 'size') || (!isVideo && audioTarget === 'size')) && (
              <div className="field">
                <label className="field__label" htmlFor="compress-media-mb">
                  Target size (MB)
                </label>
                <input
                  id="compress-media-mb"
                  className="input"
                  type="number"
                  min={1}
                  max={500}
                  value={targetMb}
                  onChange={(event) => setTargetMb(Number(event.target.value))}
                />
              </div>
            )}
          </div>
        )}

        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!ready || busy || !facts} onClick={() => void run()}>
            {busy ? 'Compressing…' : 'Compress'}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={busy || !file}
            onClick={() => {
              setFile(null);
              setFacts(null);
              setOut(null);
              setError('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!file && 'No file yet. Choose a video or an audio file.'}
        {file && facts && !busy && !out && `Ready: ${file.name}, ${formatTimecode(facts.durationSeconds)}. Choose a target and press Compress.`}
        {busy && `${progress.note}${progress.ratio === null ? '' : ` ${Math.round(progress.ratio * 100)}%`}`}
        {out && `Done: ${formatBytes(out.bytes.length)}.`}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="compress-media-result">
          <h2 id="compress-media-result">Your smaller file</h2>
          <p>{out.summary}</p>
          <p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => downloadBlob(bytesToBlob(out.bytes, `video/${outputExtension(file ?? new File([], 'x.mp4'))}`), out.name)}
            >
              Download {out.name}
            </button>
          </p>
          <p className="muted">
            Re-encoding always loses a little quality, and the size is an estimate: a complex clip may come out larger than
            the target. Check the result before you delete the original.
          </p>
        </section>
      )}
    </div>
  );
}
