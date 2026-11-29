// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for trim-media: start and end times, optional stream copy, cut in this tab.
import { useState } from 'react';
import { MediaWorkbench, type MediaOutput } from '../../components/MediaWorkbench';
import { AUDIO_INPUTS, VIDEO_INPUTS } from '../../lib/media';
import { formatTimecode, parseTimecode, trimMedia } from './engine';

export default function Tool() {
  const [start, setStart] = useState('0:00');
  const [end, setEnd] = useState('0:30');
  const [copy, setCopy] = useState(false);

  async function run(file: File, onProgress: Parameters<typeof trimMedia>[2]): Promise<MediaOutput | { message: string }> {
    const from = parseTimecode(start);
    const to = parseTimecode(end);
    if (from === null || to === null) {
      return { message: 'Use minutes and seconds, for example 0:30 or 1:05.5.' };
    }
    const result = await trimMedia({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, { start: from, end: to, copy }, onProgress);
    if (!result.ok) return { message: result.message };
    return { bytes: result.bytes, name: result.name, mime: file.type || 'application/octet-stream' };
  }

  return (
    <MediaWorkbench
      accept={`${AUDIO_INPUTS},${VIDEO_INPUTS}`}
      label="Choose the audio or video file to cut"
      runLabel={() => 'Cut the clip'}
      run={run}
      resultNote="The cut keeps the original container. Stream copy is instant but starts on the nearest keyframe; re-encoding is frame-accurate and slower."
      controls={() => (
        <>
          <div className="field-row">
            <div className="field">
              <label className="field__label" htmlFor="trim-start">
                Start (m:ss)
              </label>
              <input id="trim-start" className="input" value={start} onChange={(event) => setStart(event.target.value)} />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="trim-end">
                End (m:ss)
              </label>
              <input id="trim-end" className="input" value={end} onChange={(event) => setEnd(event.target.value)} />
            </div>
          </div>
          <p className="muted">
            {parseTimecode(start) !== null && parseTimecode(end) !== null
              ? `Cutting ${formatTimecode((parseTimecode(end) ?? 0) - (parseTimecode(start) ?? 0))} out of the middle.`
              : 'Type times as m:ss or h:mm:ss.'}
          </p>
          <label className="checkbox">
            <input type="checkbox" checked={copy} onChange={(event) => setCopy(event.target.checked)} />
            Copy the streams without re-encoding (fast, cut lands on the nearest keyframe)
          </label>
        </>
      )}
    />
  );
}
