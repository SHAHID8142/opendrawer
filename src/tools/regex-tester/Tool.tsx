// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for regex-tester: pattern, flags, live match list with group values and a replacement preview.
import { useEffect, useMemo, useState } from 'react';
import { FLAG_LABELS, MAX_MATCHES, findMatches, replaceAll, type Flags } from './pattern';

const START: Flags = { g: true, i: false, m: false, s: false, u: false };

const SAMPLE = 'Order 2024-05-11 shipped to ada@example.org.\nOrder 2024-06-02 shipped to grace@example.org.';

export default function Tool() {
  const [pattern, setPattern] = useState('(\\d{4})-(\\d{2})-(\\d{2})');
  const [flags, setFlags] = useState<Flags>(START);
  const [text, setText] = useState(SAMPLE);
  const [replacement, setReplacement] = useState('$3/$2/$1');
  const [tab, setTab] = useState<'matches' | 'replace'>('matches');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const matches = useMemo(() => findMatches(pattern, text, flags), [pattern, text, flags]);
  const replaced = useMemo(
    () => (tab === 'replace' ? replaceAll(pattern, text, flags, replacement) : null),
    [tab, pattern, text, flags, replacement],
  );

  const error = !matches.ok ? matches.message : replaced && !replaced.ok ? replaced.message : '';

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="regex-pattern">
            Pattern
          </label>
          <input
            id="regex-pattern"
            className="input mono-input"
            value={pattern}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(event) => setPattern(event.target.value)}
          />
          <p className="field__hint">JavaScript syntax: \d, \w, [A-Z], (?&lt;name&gt;…), lookarounds.</p>
        </div>

        <div className="field">
          <span className="field__label" id="regex-flags-label">
            Flags
          </span>
          <div className="cluster" role="group" aria-labelledby="regex-flags-label">
            {FLAG_LABELS.map((flag) => (
              <label key={flag.key} className="checkbox">
                <input
                  type="checkbox"
                  checked={flags[flag.key]}
                  onChange={(event) => setFlags({ ...flags, [flag.key]: event.target.checked })}
                />
                <span>
                  <code>{flag.letter}</code> {flag.label}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="regex-text">
            Text to search
          </label>
          <textarea
            id="regex-text"
            className="textarea textarea--mono"
            rows={8}
            value={text}
            spellCheck={false}
            onChange={(event) => setText(event.target.value)}
          />
        </div>

        <p className={error ? 'note note--danger' : 'status'} id="regex-status">
          {error ||
            (matches.ok
              ? `${matches.rows.length}${matches.truncated ? '+' : ''} match${matches.rows.length === 1 ? '' : 'es'}${matches.truncated ? ` — only the first ${MAX_MATCHES} are listed` : ''}.`
              : '')}
        </p>
      </div>

      <div className="card stack">
        <div className="transform-actions" role="tablist" aria-label="Result view">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'matches'}
            className={tab === 'matches' ? 'btn btn--primary' : 'btn btn--secondary'}
            onClick={() => setTab('matches')}
          >
            Matches
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'replace'}
            className={tab === 'replace' ? 'btn btn--primary' : 'btn btn--secondary'}
            onClick={() => setTab('replace')}
          >
            Replace
          </button>
        </div>

        {tab === 'replace' ? (
          <>
            <div className="field">
              <label className="field__label" htmlFor="regex-replacement">
                Replacement
              </label>
              <input
                id="regex-replacement"
                className="input mono-input"
                value={replacement}
                spellCheck={false}
                onChange={(event) => setReplacement(event.target.value)}
              />
              <p className="field__hint">$1 and $&amp; insert a group and the whole match; $$ is a literal dollar sign.</p>
            </div>
            {replaced && replaced.ok ? (
              <>
                <p className="status">{`${replaced.count} replacement${replaced.count === 1 ? '' : 's'} in the preview.`}</p>
                <div className="field">
                  <label className="field__label" htmlFor="regex-replaced">
                    Result
                  </label>
                  <textarea id="regex-replaced" className="textarea textarea--mono" rows={8} readOnly value={replaced.text} />
                </div>
              </>
            ) : null}
          </>
        ) : matches.ok && matches.rows.length > 0 ? (
          <div className="table-scroll">
            <table className="table">
              <caption className="sr-only">Every match, with its line and captured groups</caption>
              <thead>
                <tr>
                  <th scope="col">Line</th>
                  <th scope="col">Match</th>
                  <th scope="col">Groups</th>
                </tr>
              </thead>
              <tbody>
                {matches.rows.map((row, i) => (
                  <tr key={`${row.index}-${i}`}>
                    <td>{row.line}</td>
                    <td>
                      <code>{row.text === '' ? '(empty)' : row.text}</code>
                    </td>
                    <td>
                      {row.groups.length === 0 ? (
                        <span className="muted">—</span>
                      ) : (
                        row.groups.map((group) => (
                          <code key={group.name} className="muted">
                            {group.name}={group.value === undefined ? 'undef' : JSON.stringify(group.value)}{' '}
                          </code>
                        ))
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No matches yet.</p>
        )}
      </div>
    </div>
  );
}
