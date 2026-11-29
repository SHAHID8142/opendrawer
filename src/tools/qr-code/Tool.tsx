// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for qr-code: content type on the left, style and preview on the right. Everything is
// generated in this tab — no image service, no short links, no tracking.
import { useEffect, useMemo, useState } from 'react';
import type { EcLevel } from './tables';
import { buildPayload, ContentForm, defaultFields, KINDS, type FieldMap } from './ContentForm';
import { encodeQr } from './encode';
import { buildMatrix } from './matrix';
import { QrPreview } from './QrPreview';
import { DEFAULT_STYLE, styleWarnings, type QrStyle } from './render';
import { StylePanel, type LogoState } from './StylePanel';
import type { PayloadKind } from './payloads';

const LEVELS: { value: EcLevel; label: string }[] = [
  { value: 'L', label: 'L — ~7% recoverable, smallest' },
  { value: 'M', label: 'M — ~15% (default)' },
  { value: 'Q', label: 'Q — ~25%' },
  { value: 'H', label: 'H — ~30%, best with a logo' },
];

export default function Tool() {
  const [kind, setKind] = useState<PayloadKind>('url');
  const [fields, setFields] = useState<FieldMap>(defaultFields);
  const [level, setLevel] = useState<EcLevel>('M');
  const [style, setStyle] = useState<QrStyle>(DEFAULT_STYLE);
  const [logo, setLogo] = useState<LogoState>({ src: null, ratio: 0.18 });
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const payload = useMemo(() => buildPayload(kind, fields), [kind, fields]);
  const encoded = useMemo(() => (payload.trim() === '' ? null : encodeQr(payload, level)), [payload, level]);
  const matrix = useMemo(
    () => (encoded && encoded.ok ? buildMatrix(encoded.codewords, encoded.version, level) : null),
    [encoded, level],
  );
  const warnings = useMemo(
    () => (encoded && encoded.ok ? styleWarnings(style, logo.src ? logo.ratio : 0, level) : []),
    [encoded, style, logo, level],
  );
  const fileName = `qr-${kind}`;

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <span className="field__label">What should the code carry?</span>
          <div className="transform-actions" role="group" aria-label="Content type">
            {KINDS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="btn btn--secondary"
                aria-pressed={kind === item.id}
                onClick={() => setKind(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <ContentForm kind={kind} fields={fields} disabled={!ready} onChange={(patch) => setFields((current) => ({ ...current, ...patch }))} />

        <div className="field">
          <label className="field__label" htmlFor="qr-level">
            Error correction
          </label>
          <select id="qr-level" className="select" value={level} onChange={(event) => setLevel(event.target.value as EcLevel)}>
            {LEVELS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <p className="field__hint">A higher level survives more damage and a bigger logo, and makes the squares more numerous.</p>
        </div>
      </div>

      <StylePanel style={style} onStyle={(patch) => setStyle((current) => ({ ...current, ...patch }))} logo={logo} onLogo={(patch) => setLogo((current) => ({ ...current, ...patch }))} warnings={warnings} />

      <p className="status" role="status" aria-live="polite">
        {payload.trim() === '' && 'Fill in the fields above to make a code.'}
        {encoded && !encoded.ok && 'That text does not fit a QR code. The reason is below.'}
        {encoded && encoded.ok && `Version ${encoded.version}, ${encoded.mode} mode, ${encoded.bytes} bytes, level ${level}.`}
      </p>

      {encoded && !encoded.ok && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{encoded.message}</p>
        </div>
      )}

      {encoded && encoded.ok && matrix && <QrPreview modules={matrix.modules} size={matrix.size} style={style} logo={logo} fileName={fileName} />}
    </div>
  );
}
