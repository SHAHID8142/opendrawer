// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for extract-audio: take the sound out of a video in MP3, WAV or M4A.
import { useState } from 'react';
import { MediaWorkbench, type MediaOutput } from '../../components/MediaWorkbench';
import { AUDIO_FORMATS, AUDIO_INPUTS, VIDEO_INPUTS } from '../../lib/media';
import { extractAudio } from './engine';

export default function Tool() {
  const [formatId, setFormatId] = useState('mp3');

  async function run(file: File, onProgress: Parameters<typeof extractAudio>[2]): Promise<MediaOutput | { message: string }> {
    const result = await extractAudio({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, formatId, onProgress);
    if (!result.ok) return { message: result.message };
    return { bytes: result.bytes, name: result.name, mime: result.mime };
  }

  return (
    <MediaWorkbench
      accept={`${VIDEO_INPUTS},${AUDIO_INPUTS}`}
      label="Choose the video (or audio file) to take sound from"
      runLabel={() => 'Extract the audio'}
      run={run}
      resultNote="Only the sound track is kept. A file without audio, or with a codec this build lacks, is refused with a reason."
      controls={() => (
        <div className="field">
          <label className="field__label" htmlFor="audio-format">
            Audio format
          </label>
          <select id="audio-format" className="select" value={formatId} onChange={(event) => setFormatId(event.target.value)}>
            {AUDIO_FORMATS.map((format) => (
              <option key={format.id} value={format.id}>
                {format.label}
              </option>
            ))}
          </select>
        </div>
      )}
    />
  );
}
