// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for video-to-gif: frame rate and width, then a two-pass palette render in this tab.
import { useState } from 'react';
import { MediaWorkbench, type MediaOutput } from '../../components/MediaWorkbench';
import { VIDEO_INPUTS } from '../../lib/media';
import { validateGif, videoToGif } from './engine';

export default function Tool() {
  const [fps, setFps] = useState('12');
  const [width, setWidth] = useState('480');

  async function run(file: File, onProgress: Parameters<typeof videoToGif>[2]): Promise<MediaOutput | { message: string }> {
    const options = { fps: Number(fps), width: Number(width) };
    const invalid = validateGif(options);
    if (invalid) return { message: invalid };
    const result = await videoToGif({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, options, onProgress);
    if (!result.ok) return { message: result.message };
    return { bytes: result.bytes, name: result.name, mime: 'image/gif' };
  }

  return (
    <MediaWorkbench
      accept={VIDEO_INPUTS}
      label="Choose the video to turn into a GIF"
      runLabel={() => 'Make the GIF'}
      run={run}
      resultNote="A GIF has 256 colours and no sound. Lower the frame rate or width if the file is too heavy to share."
      controls={() => (
        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="gif-fps">
              Frames per second (5–30)
            </label>
            <input id="gif-fps" className="input" type="number" min={5} max={30} value={fps} onChange={(event) => setFps(event.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="gif-width">
              Width in pixels (64–960)
            </label>
            <input id="gif-width" className="input" type="number" min={64} max={960} value={width} onChange={(event) => setWidth(event.target.value)} />
          </div>
        </div>
      )}
    />
  );
}
