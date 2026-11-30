// SPDX-License-Identifier: AGPL-3.0-or-later
// The input half of writing-check: the text box, the language pack, and the file and clear actions.
import { LANGUAGE_PACKS } from '../../lib/spellcheck/packs/registry';
import type { Checker } from './useChecker';
import { writingStats } from './rules';

interface Props {
  checker: Checker;
}

export function SourcePanel({ checker }: Props) {
  const live = writingStats(checker.text);
  const locked = !checker.ready || checker.busy;

  return (
    <div className="card">
      <div className="field">
        <label className="field__label" htmlFor="writing-text">
          Your text
        </label>
        <textarea
          id="writing-text"
          className="textarea"
          rows={10}
          value={checker.text}
          disabled={locked}
          placeholder="Paste or type text here. Nothing is uploaded and no model is involved."
          onChange={(event) => checker.editText(event.target.value)}
        />
        <p className="field__hint">
          {live.words} words · {live.characters} characters · about {live.readingMinutes} min to read
        </p>
      </div>

      <div className="form__row">
        <div className="field">
          <label className="field__label" htmlFor="writing-language">
            Language
          </label>
          <select
            id="writing-language"
            className="select"
            value={checker.language}
            disabled={locked}
            onChange={(event) => checker.chooseLanguage(event.target.value)}
          >
            {LANGUAGE_PACKS.map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.label}
              </option>
            ))}
          </select>
          <p className="field__hint">The dictionary loads from this site when you first check.</p>
        </div>
        <div className="field">
          <span className="field__label">Text file</span>
          <div className="drop-bar__actions">
            <button type="button" className="btn btn--secondary" disabled={locked} onClick={() => checker.fileRef.current?.click()}>
              Open a .txt or .md
            </button>
            <button type="button" className="btn btn--secondary" disabled={locked || checker.text === ''} onClick={checker.clearText}>
              Clear
            </button>
          </div>
          <input
            ref={checker.fileRef}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            hidden
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              if (chosen) void checker.loadFile(chosen);
            }}
          />
        </div>
      </div>
    </div>
  );
}
