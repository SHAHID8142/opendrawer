// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for bmi-calculator: metric or imperial input, the index, its WHO band and the weight
// range for that height. The wording stays a screening result, not a diagnosis.
import { useEffect, useState } from 'react';
import { calculateBmi, round, type HeightUnit, type WeightUnit } from './bmi';

export default function Tool() {
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('kg');
  const [heightUnit, setHeightUnit] = useState<HeightUnit>('cm');
  const [weight, setWeight] = useState('70');
  const [height, setHeight] = useState('175');
  const [feet, setFeet] = useState('5');
  const [inches, setInches] = useState('9');
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  const outcome = calculateBmi({
    weight: Number(weight),
    weightUnit,
    height: heightUnit === 'cm' ? Number(height) : Number(feet),
    heightUnit,
    inches: Number(inches),
  });
  const result = outcome.ok ? outcome.result : null;

  function switchWeight(unit: WeightUnit) {
    if (unit === weightUnit) return;
    const value = Number(weight);
    if (Number.isFinite(value) && value > 0) {
      setWeight(String(round(unit === 'kg' ? value / 2.2046226218 : value * 2.2046226218)));
    }
    setWeightUnit(unit);
  }

  function switchHeight(unit: HeightUnit) {
    if (unit === heightUnit) return;
    setHeightUnit(unit);
  }

  return (
    <div className="stack" data-ready={ready ? 'true' : 'false'}>
      <div className="card stack">
        <div className="field">
          <span className="field__label">Weight</span>
          <div className="field-row">
            <div className="field">
              <label className="field__label" htmlFor="bmi-weight">
                {weightUnit === 'kg' ? 'Kilograms' : 'Pounds'}
              </label>
              <input id="bmi-weight" className="input" inputMode="decimal" value={weight} disabled={!ready} onChange={(event) => setWeight(event.target.value)} />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="bmi-weight-unit">
                Unit
              </label>
              <select id="bmi-weight-unit" className="select" value={weightUnit} disabled={!ready} onChange={(event) => switchWeight(event.target.value as WeightUnit)}>
                <option value="kg">Kilograms</option>
                <option value="lb">Pounds</option>
              </select>
            </div>
          </div>
        </div>

        <div className="field">
          <span className="field__label">Height</span>
          <div className="field-row">
            <div className="field">
              <label className="field__label" htmlFor="bmi-height-unit">
                Unit
              </label>
              <select id="bmi-height-unit" className="select" value={heightUnit} disabled={!ready} onChange={(event) => switchHeight(event.target.value as HeightUnit)}>
                <option value="cm">Centimetres</option>
                <option value="ftin">Feet and inches</option>
              </select>
            </div>
            {heightUnit === 'cm' ? (
              <div className="field">
                <label className="field__label" htmlFor="bmi-height">
                  Centimetres
                </label>
                <input id="bmi-height" className="input" inputMode="decimal" value={height} disabled={!ready} onChange={(event) => setHeight(event.target.value)} />
              </div>
            ) : (
              <>
                <div className="field">
                  <label className="field__label" htmlFor="bmi-feet">
                    Feet
                  </label>
                  <input id="bmi-feet" className="input" inputMode="numeric" value={feet} disabled={!ready} onChange={(event) => setFeet(event.target.value)} />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="bmi-inches">
                    Inches
                  </label>
                  <input id="bmi-inches" className="input" inputMode="numeric" value={inches} disabled={!ready} onChange={(event) => setInches(event.target.value)} />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <p className="status" role="status" aria-live="polite">
        {!outcome.ok && 'The index could not be calculated. The reason is below.'}
        {result && `BMI ${round(result.bmi)} — ${result.band}.`}
      </p>

      {!outcome.ok && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{outcome.message}</p>
        </div>
      )}

      {result && (
        <div className="card stack" aria-label="BMI result">
          <p className="readability-score" id="bmi-value">
            {round(result.bmi)} <span className="readability-scale">BMI</span>
          </p>
          <dl className="stat-grid">
            <div>
              <dt>WHO band</dt>
              <dd id="bmi-band">{result.band}</dd>
            </div>
            <div>
              <dt>Healthy weight for this height</dt>
              <dd>
                {round(result.healthyRange.low)}–{round(result.healthyRange.high)} {weightUnit}
              </dd>
            </div>
          </dl>
          <p className="muted">
            BMI compares weight with height. It does not measure body fat, muscle or health, and it reads high for
            muscular people and low for older adults. Not a diagnosis — ask a clinician about your own numbers.
          </p>
        </div>
      )}
    </div>
  );
}
