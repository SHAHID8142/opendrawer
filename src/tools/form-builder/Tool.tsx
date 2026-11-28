// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for form-builder: add named text, checkbox and dropdown fields, download the form.
import { useEffect, useState } from 'react';
import { ResultPreviewButton } from '../../components/ResultPreviewButton';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { buildFormPdf, MAX_FORM_FIELDS, MAX_NAME_LENGTH, type FormFieldSpec } from './engine';

type Phase = 'idle' | 'working' | 'done' | 'error';
type Kind = FormFieldSpec['kind'];

function emptyField(): FormFieldSpec {
  return { name: '', kind: 'text', choices: [] };
}

export default function Tool() {
  const [fields, setFields] = useState<FormFieldSpec[]>([emptyField()]);
  const [size, setSize] = useState<'a4' | 'letter'>('a4');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; fields: number; pages: number } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const busy = phase === 'working';
  const canRun = ready && !busy && fields.length > 0;

  function update(index: number, patch: Partial<FormFieldSpec>) {
    setFields((current) => current.map((field, i) => (i === index ? { ...field, ...patch } : field)));
    setOut(null);
    setPhase('idle');
  }

  async function run() {
    setPhase('working');
    setError(null);
    setOut(null);
    try {
      const result = await buildFormPdf({ name: 'form.pdf' }, { fields, size });
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setOut({ bytes: result.bytes, fields: result.fields, pages: result.pages });
      setPhase('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The form could not be built.');
      setPhase('error');
    }
  }

  function save() {
    if (!out) return;
    downloadBlob(bytesToBlob(out.bytes, 'application/pdf'), 'form.pdf');
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="note note--warning">
        <p>
          A form built here is a standard AcroForm: fillable in any viewer, no calculations and
          no XFA. Field names must be unique, Latin, and under 80 characters.
        </p>
      </div>

      <div className="card stack">
        {fields.map((field, index) => (
          <fieldset className="fieldset" key={index} disabled={!ready || busy}>
            <legend>Field {index + 1}</legend>
            <p className="cluster">
              <span className="field">
                <label className="field__label" htmlFor={`form-name-${index}`}>
                  Name / label
                </label>
                <input
                  id={`form-name-${index}`}
                  className="input"
                  type="text"
                  value={field.name}
                  maxLength={MAX_NAME_LENGTH}
                  placeholder="Email address"
                  onChange={(event) => update(index, { name: event.target.value })}
                />
              </span>
              <span className="field">
                <label className="field__label" htmlFor={`form-kind-${index}`}>
                  Kind
                </label>
                <select
                  id={`form-kind-${index}`}
                  className="select"
                  value={field.kind}
                  onChange={(event) => update(index, {
                    kind: event.target.value as Kind,
                    choices: event.target.value === 'dropdown' ? field.choices : [],
                  })}
                >
                  <option value="text">Text line</option>
                  <option value="checkbox">Checkbox</option>
                  <option value="dropdown">Dropdown</option>
                </select>
              </span>
            </p>
            {field.kind === 'dropdown' && (
              <div className="field">
                <label className="field__label" htmlFor={`form-choices-${index}`}>
                  Choices (comma-separated)
                </label>
                <input
                  id={`form-choices-${index}`}
                  className="input"
                  type="text"
                  placeholder="Yes, No, Maybe"
                  value={field.choices.join(', ')}
                  onChange={(event) => update(index, { choices: event.target.value.split(',') })}
                />
              </div>
            )}
          </fieldset>
        ))}

        <p className="cluster">
          <button
            type="button"
            className="btn btn--secondary"
            disabled={!ready || busy || fields.length >= MAX_FORM_FIELDS}
            onClick={() => {
              setFields((current) => [...current, emptyField()]);
              setOut(null);
              setPhase('idle');
            }}
          >
            Add a field
          </button>
          {fields.length > 1 && (
            <button
              type="button"
              className="btn btn--ghost"
              disabled={!ready || busy}
              onClick={() => {
                setFields((current) => current.slice(0, -1));
                setOut(null);
                setPhase('idle');
              }}
            >
              Remove the last field
            </button>
          )}
        </p>

        <div className="field">
          <label className="field__label" htmlFor="form-size">
            Page size
          </label>
          <select
            id="form-size"
            className="select"
            value={size}
            disabled={busy}
            onChange={(event) => {
              setSize(event.target.value as 'a4' | 'letter');
              setOut(null);
              setPhase('idle');
            }}
          >
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
          </select>
        </div>

        <p>
          <button type="button" className="btn btn--primary" disabled={!canRun} onClick={() => void run()}>
            {busy ? 'Building…' : 'Build the form'}
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && 'Add fields to begin.'}
        {phase === 'working' && 'Building the form…'}
        {phase === 'done' && out && `Built a form with ${out.fields} field${out.fields === 1 ? '' : 's'} on ${out.pages} page${out.pages === 1 ? '' : 's'}.`}
        {phase === 'error' && 'The form was not built. The reason is below.'}
      </p>

      {error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{error}</p>
        </div>
      )}

      {out && (
        <section className="card stack" aria-labelledby="form-result-heading">
          <h2 id="form-result-heading">Your fillable PDF</h2>
          <p>
            <button type="button" className="btn btn--primary" onClick={save}>
              Download the form
            </button>
          </p>
          <ResultPreviewButton bytes={out.bytes} filename="form.pdf" />
          <p className="muted">The fields are fillable in any standard viewer, including this site's Fill forms tool.</p>
        </section>
      )}
    </div>
  );
}
