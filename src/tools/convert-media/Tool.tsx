// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for convert-media: pick a target format, then hand the file to the shared workbench.
import { useState } from 'react';
import { MediaWorkbench, type MediaOutput } from '../../components/MediaWorkbench';
import { AUDIO_FORMATS, AUDIO_INPUTS, formatById, VIDEO_FORMATS, VIDEO_INPUTS } from '../../lib/media';
import { convertMedia } from './engine';

export default function Tool() {
  const [formatId, setFormatId] = useState('mp3');

  async function run(file: File, onProgress: Parameters<typeof convertMedia>[2]): Promise<MediaOutput | { message: string }> {
    const result = await convertMedia({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, formatId, onProgress);
    if (!result.ok) return { message: result.message };
    return { bytes: result.bytes, name: result.name, mime: result.mime };
  }

  return (
    <MediaWorkbench
      accept={`${AUDIO_INPUTS},${VIDEO_INPUTS}`}
      label="Choose an audio or video file"
      runLabel={() => `Convert to ${formatById(formatId)?.label ?? 'file'}`}
      run={run}
      resultNote="Media that is already compressed will not shrink again without losing quality; a larger result is normal for short clips."
      controls={() => (
        <div className="field">
          <label className="field__label" htmlFor="media-format">
            Convert to
          </label>
          <select id="media-format" className="select" value={formatId} onChange={(event) => setFormatId(event.target.value)}>
            <optgroup label="Audio">
              {AUDIO_FORMATS.map((format) => (
                <option key={format.id} value={format.id}>
                  {format.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Video">
              {VIDEO_FORMATS.filter((format) => format.id !== 'gif').map((format) => (
                <option key={format.id} value={format.id}>
                  {format.label}
                </option>
              ))}
            </optgroup>
          </select>
          <p className="field__hint">
            Converting a video to an audio format throws the picture away. Use {`Extract audio`} when that is what you
            want.
          </p>
        </div>
      )}
    />
  );
}
