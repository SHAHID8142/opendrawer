// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for yaml-json: both directions, as you type, with the error line kept from the parser.
import { useEffect, useMemo, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { jsonToYaml, yamlToJson } from './convert';

type Direction = 'yaml' | 'json';

export default function Tool() {
  const [direction, setDirection] = useState<Direction>('yaml');
  const [input, setInput] = useState('');
  const [indent, setIndent] = useState(2);
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const result = useMemo(
    () => (direction === 'yaml' ? yamlToJson(input, indent) : jsonToYaml(input, indent)),
    [direction, input, indent],
  );

  async function copy() {
    if (!result.ok) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setNotice('Copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; select the result and copy it.');
    }
  }

  const outExtension = direction === 'yaml' ? 'json' : 'yaml';

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <span className="field__label" id="convert-direction-label">
            Direction
          </span>
          <div className="transform-actions" role="group" aria-labelledby="convert-direction-label">
            <button
              type="button"
              className={direction === 'yaml' ? 'btn btn--primary' : 'btn btn--secondary'}
              aria-pressed={direction === 'yaml'}
              onClick={() => {
                setDirection('yaml');
                setNotice('');
              }}
            >
              YAML → JSON
            </button>
            <button
              type="button"
              className={direction === 'json' ? 'btn btn--primary' : 'btn btn--secondary'}
              aria-pressed={direction === 'json'}
              onClick={() => {
                setDirection('json');
                setNotice('');
              }}
            >
              JSON → YAML
            </button>
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="yaml-input">
            {direction === 'yaml' ? 'YAML to convert' : 'JSON to convert'}
          </label>
          <textarea
            id="yaml-input"
            className="textarea textarea--mono"
            rows={12}
            value={input}
            disabled={!ready}
            spellCheck={false}
            placeholder={direction === 'yaml' ? 'service: api\nreplicas: 3\nhosts:\n  - a.example.org' : '{"service":"api","replicas":3}'}
            onChange={(event) => {
              setInput(event.target.value);
              setNotice('');
            }}
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="yaml-file">
              …or open a file
            </label>
            <input
              id="yaml-file"
              className="input"
              type="file"
              accept={direction === 'yaml' ? '.yaml,.yml,.txt' : '.json,.txt'}
              disabled={!ready}
              onChange={async (event) => {
                const chosen = event.target.files?.[0];
                if (!chosen) return;
                setInput(await chosen.text());
                setNotice('');
              }}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="yaml-indent">
              Indent
            </label>
            <select id="yaml-indent" className="select" value={indent} onChange={(event) => setIndent(Number(event.target.value))}>
              <option value={2}>2 spaces</option>
              <option value={4}>4 spaces</option>
              <option value={8}>8 spaces</option>
            </select>
          </div>
        </div>

        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={!result.ok} onClick={() => void copy()}>
            Copy the result
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={!result.ok}
            onClick={() => result.ok && downloadBlob(bytesToBlob(new TextEncoder().encode(result.text), 'text/plain;charset=utf-8'), `converted.${outExtension}`)}
          >
            Download .{outExtension}
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={!result.ok || !result.ok}
            onClick={() => {
              if (result.ok) {
                setInput(result.text);
                setDirection(direction === 'yaml' ? 'json' : 'yaml');
                setNotice('Result moved into the input, so it is now converted back.');
              }
            }}
          >
            Swap
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={input === ''}
            onClick={() => {
              setInput('');
              setNotice('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {input.trim() === '' && 'Nothing to convert yet.'}
        {result.ok && input.trim() !== '' && `${result.keys} values across ${result.lines} lines.`}
        {!result.ok && input.trim() !== '' && 'The input could not be converted. The reason is below.'}
        {notice && ` ${notice}`}
      </p>

      {!result.ok && input.trim() !== '' && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{result.message}</p>
        </div>
      )}

      {result.ok && (
        <section className="card stack" aria-labelledby="yaml-result">
          <h2 id="yaml-result">Result</h2>
          <div className="field">
            <label className="field__label" htmlFor="yaml-output">
              Converted {outExtension.toUpperCase()}
            </label>
            <textarea id="yaml-output" className="textarea textarea--mono" rows={12} value={result.text} readOnly />
          </div>
        </section>
      )}
    </div>
  );
}
