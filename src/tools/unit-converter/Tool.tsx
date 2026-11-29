// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for unit-converter: pick a family, type a value, see the converted number as you type.
import { useEffect, useState } from 'react';
import { convert, formatNumber, groupById, parseNumber, UNIT_GROUPS, type UnitGroup } from './units';

export default function Tool() {
  const [groupId, setGroupId] = useState('length');
  const [fromId, setFromId] = useState('m');
  const [toId, setToId] = useState('ft');
  const [amount, setAmount] = useState('1');
  const [copied, setCopied] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);
  const group: UnitGroup = groupById(groupId) ?? UNIT_GROUPS[0]!;
  const value = parseNumber(amount);
  const result = value === null ? null : convert(value, group, fromId, toId);
  const to = group.units.find((unit) => unit.id === toId);

  function chooseGroup(nextId: string) {
    const next = groupById(nextId);
    if (!next) return;
    setGroupId(nextId);
    setFromId(next.units[0]?.id ?? '');
    setToId(next.units[1]?.id ?? next.units[0]?.id ?? '');
    setCopied('');
  }

  function swap() {
    setFromId(toId);
    setToId(fromId);
    if (result !== null) setAmount(String(Number(result.toFixed(10))));
    setCopied('');
  }

  async function copy() {
    if (result === null) return;
    try {
      await navigator.clipboard.writeText(formatNumber(result));
      setCopied('Copied to the clipboard.');
    } catch {
      setCopied('Your browser blocked the clipboard; select the number and copy it.');
    }
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <label className="field__label" htmlFor="unit-group">
            What are you converting?
          </label>
          <select id="unit-group" className="select" value={groupId} disabled={!ready} onChange={(event) => chooseGroup(event.target.value)}>
            {UNIT_GROUPS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor="unit-amount">
              Value
            </label>
            <input
              id="unit-amount"
              className="input"
              inputMode="decimal"
              value={amount}
              disabled={!ready}
              spellCheck={false}
              onChange={(event) => {
                setAmount(event.target.value);
                setCopied('');
              }}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="unit-from">
              From
            </label>
            <select id="unit-from" className="select" value={fromId} disabled={!ready} onChange={(event) => setFromId(event.target.value)}>
              {group.units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="unit-to">
              To
            </label>
            <select id="unit-to" className="select" value={toId} disabled={!ready} onChange={(event) => setToId(event.target.value)}>
              {group.units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="cluster">
          <button type="button" className="btn btn--secondary" disabled={!ready} onClick={swap}>
            Swap units
          </button>
          <button type="button" className="btn btn--secondary" disabled={!ready || result === null} onClick={() => void copy()}>
            Copy result
          </button>
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {value === null && 'Type a number to convert. Letters and commas are not read as numbers.'}
        {value !== null && result !== null && `${formatNumber(value)} ${group.units.find((u) => u.id === fromId)?.suffix ?? ''} is ${formatNumber(result)} ${to?.suffix ?? ''}.`}
        {copied && ` ${copied}`}
      </p>

      {value !== null && result !== null && (
        <div className="card stack" aria-label="Conversion result">
          <p className="readability-score" id="unit-result">
            {formatNumber(result)} <span className="readability-scale">{to?.suffix}</span>
          </p>
          <p className="muted">
            One {group.units.find((u) => u.id === fromId)?.label.toLowerCase()} equals{' '}
            {formatNumber(convert(1, group, fromId, toId) ?? 0)} {to?.label.toLowerCase()}.
          </p>
        </div>
      )}

      {value === null && amount.trim() !== '' && (
        <div className="note note--danger">
          <h2>That is not a number</h2>
          <p>Use digits and a single decimal point, for example 12.5. Fractions such as 1/2 are not read.</p>
        </div>
      )}
    </div>
  );
}
