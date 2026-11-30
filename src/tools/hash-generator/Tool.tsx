// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for hash-generator: every SHA-2 digest for the pasted text or the chosen file, at once.
import { useEffect, useState } from 'react';
import { HASHES, fingerprint, hashBytes, hashText, type HashAlgorithm } from './hash';

interface Digests {
  algorithm: HashAlgorithm;
  hex: string;
  bits: number;
}

export default function Tool() {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [digests, setDigests] = useState<Digests[]>([]);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const results = await Promise.all(HASHES.map(async (entry) => {
          const outcome = await hashBytes(bytes, entry.id);
          return outcome.ok ? { algorithm: entry.id, hex: outcome.hex, bits: outcome.bits } : null;
        }));
        if (!cancelled) setDigests(results.filter((entry): entry is Digests => entry !== null));
        return;
      }
      if (text === '') {
        if (!cancelled) setDigests([]);
        return;
      }
      const results = await Promise.all(HASHES.map(async (entry) => {
        const outcome = await hashText(text, entry.id);
        return outcome.ok ? { algorithm: entry.id, hex: outcome.hex, bits: outcome.bits } : null;
      }));
      if (!cancelled) setDigests(results.filter((entry): entry is Digests => entry !== null));
    }
    void run().catch(() => {
      if (!cancelled) setError('The hash could not be computed in this browser.');
    });
    return () => {
      cancelled = true;
    };
  }, [text, file]);

  const source = file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` : `${text.length.toLocaleString('en-US')} characters`;

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="hash-input">
            Text to hash
          </label>
          <textarea
            id="hash-input"
            className="textarea textarea--mono"
            rows={6}
            value={text}
            disabled={!ready || file !== null}
            spellCheck={false}
            placeholder="Paste text, or choose a file instead"
            onChange={(event) => {
              setText(event.target.value);
              setError('');
            }}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="hash-file">
            …or hash a file (it stays in this tab)
          </label>
          <input
            id="hash-file"
            className="input"
            type="file"
            disabled={!ready}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setError('');
            }}
          />
        </div>
        <p className="cluster">
          <button
            type="button"
            className="btn btn--secondary"
            disabled={text === '' && file === null}
            onClick={() => {
              setText('');
              setFile(null);
              setError('');
            }}
          >
            Clear
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {text === '' && file === null && 'Nothing to hash yet.'}
        {(text !== '' || file !== null) && `Hashed ${source}: four digests below.`}
        {error && ` ${error}`}
      </p>

      {digests.length > 0 && (
        <section className="card stack" aria-labelledby="hash-result">
          <h2 id="hash-result">Digests</h2>
          <ul className="stack" role="list">
            {digests.map((entry) => (
              <li key={entry.algorithm}>
                <p className="field__label">
                  {entry.algorithm} · {entry.bits} bits · starts {fingerprint(entry.hex)}
                </p>
                <p className="hash-line">{entry.hex}</p>
              </li>
            ))}
          </ul>
          <p className="muted">
            Comparing only a few leading characters is fine for spotting a changed file, never for checking a signature.
            A hash proves the bytes are the same; it does not prove who made them.
          </p>
        </section>
      )}
    </div>
  );
}
