// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for zip-files: two modes in one page, because "make a zip" and "open a zip" are the same job.
import { useEffect, useState } from 'react';
import { CreatePanel } from './CreatePanel';
import { ExtractPanel } from './ExtractPanel';

type Mode = 'create' | 'extract';

export default function Tool() {
  const [mode, setMode] = useState<Mode>('create');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="field">
        <span className="field__label" id="zip-mode-label">
          What do you want to do?
        </span>
        <div className="transform-actions" role="group" aria-labelledby="zip-mode-label">
          <button
            type="button"
            className={mode === 'create' ? 'btn btn--primary' : 'btn btn--secondary'}
            aria-pressed={mode === 'create'}
            onClick={() => setMode('create')}
          >
            Make an archive
          </button>
          <button
            type="button"
            className={mode === 'extract' ? 'btn btn--primary' : 'btn btn--secondary'}
            aria-pressed={mode === 'extract'}
            onClick={() => setMode('extract')}
          >
            Open an archive
          </button>
        </div>
      </div>

      {mode === 'create' ? <CreatePanel /> : <ExtractPanel />}
    </div>
  );
}
