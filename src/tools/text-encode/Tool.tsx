// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for text-encode: Base64, percent-encoding and HTML escaping, each direction, as you type.
import { useEffect, useState } from 'react';
import {
  base64Decode,
  base64Encode,
  htmlDecode,
  htmlEncode,
  percentDecode,
  percentEncode,
  type Base64Variant,
  type PercentMode,
} from './encode';

type Task = 'base64' | 'percent' | 'html';
type Direction = 'encode' | 'decode';

export default function Tool() {
  const [task, setTask] = useState<Task>('base64');
  const [input, setInput] = useState('');
  const [variant, setVariant] = useState<Base64Variant>('standard');
  const [mode, setMode] = useState<PercentMode>('component');
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const result = ((): { text: string; error: string } => {
    const source = input;
    if (source === '') return { text: '', error: '' };
    if (task === 'base64') {
      const decoded = base64Decode(source);
      // Base64 is not self-describing, so the input decides the direction: valid base64 decodes,
      // anything else encodes. A button pair would only get in the way.
      if (decoded.ok) return { text: decoded.text, error: '' };
      return { text: base64Encode(source, variant), error: '' };
    }
    if (task === 'percent') {
      const decoded = percentDecode(source);
      if (decoded.ok) return { text: decoded.text, error: '' };
      return { text: percentEncode(source, mode), error: '' };
    }
    const looksEncoded = /&(amp|lt|gt|quot|#39);/.test(source);
    return { text: looksEncoded ? htmlDecode(source) : htmlEncode(source), error: '' };
  })();

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.text);
      setNotice('Copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; select the text and copy it.');
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <span className="field__label" id="encode-task-label">What to convert</span>
          <div className="transform-actions" role="group" aria-labelledby="encode-task-label">
            {([
              ['base64', 'Base64'],
              ['percent', 'URL / percent'],
              ['html', 'HTML escape'],
            ] as [Task, string][]).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={task === value ? 'btn btn--primary' : 'btn btn--secondary'}
                aria-pressed={task === value}
                onClick={() => {
                  setTask(value);
                  setNotice('');
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {task === 'base64' && (
          <div className="field">
            <label className="field__label" htmlFor="encode-variant">Output alphabet</label>
            <select id="encode-variant" className="select" value={variant} onChange={(event) => setVariant(event.target.value as Base64Variant)}>
              <option value="standard">Standard (+ and /)</option>
              <option value="url">URL-safe (- and _, padding removed)</option>
            </select>
          </div>
        )}

        {task === 'percent' && (
          <div className="field">
            <label className="field__label" htmlFor="encode-mode">Encode as</label>
            <select id="encode-mode" className="select" value={mode} onChange={(event) => setMode(event.target.value as PercentMode)}>
              <option value="component">A single value (everything but A–Z a–z 0–9 - _ . ~)</option>
              <option value="path">A path or whole URL (spaces and ? escaped)</option>
              <option value="query">A query-string value (spaces become +)</option>
              <option value="all">Everything, byte by byte</option>
            </select>
          </div>
        )}

        <div className="field">
          <label className="field__label" htmlFor="encode-input">
            Paste text — it is converted both ways as you type
          </label>
          <textarea
            id="encode-input"
            className="textarea textarea--mono"
            rows={7}
            value={input}
            disabled={!ready}
            spellCheck={false}
            placeholder={task === 'base64' ? 'SGVsbG8sIHdvcmxk' : task === 'percent' ? 'a b&c' : '<b>bold & bright</b>'}
            onChange={(event) => {
              setInput(event.target.value);
              setNotice('');
            }}
          />
        </div>

        <p className="cluster">
          <button type="button" className="btn btn--primary" disabled={result.text === ''} onClick={() => void copy()}>
            Copy the result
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
          <button
            type="button"
            className="btn btn--secondary"
            disabled={result.text === ''}
            onClick={() => {
              // Feeding the result back in is how you check a round trip without a second box.
              setInput(result.text);
              setNotice('Result moved into the input, so it is now converted the other way.');
            }}
          >
            Swap
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {input === '' && 'Nothing to convert yet.'}
        {input !== '' && `Converted ${input.length.toLocaleString('en-US')} characters.`}
        {notice && ` ${notice}`}
      </p>

      <section className="card stack" aria-labelledby="encode-result">
        <h2 id="encode-result">Result</h2>
        <div className="field">
          <label className="field__label" htmlFor="encode-output">Converted text</label>
          <textarea id="encode-output" className="textarea textarea--mono" rows={7} value={result.text} readOnly />
        </div>
        <p className="muted">
          Base64 is detected automatically: text that already decodes is decoded, anything else is encoded. Base64 is
          not encryption — anyone can reverse it.
        </p>
      </section>
    </div>
  );
}
