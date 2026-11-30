// SPDX-License-Identifier: AGPL-3.0-or-later
// UI for writing-check: local dictionary + rule checks, with one-click fixes. This file is
// composition only; the state lives in useChecker and the two halves live in their own files.
import { AllowList } from './AllowList';
import { ResultPanel } from './ResultPanel';
import { SourcePanel } from './SourcePanel';
import { useChecker } from './useChecker';

export default function Tool() {
  const checker = useChecker();
  const { analysis, phase, text } = checker;
  const mechanics = analysis?.issues.some(
    (issue) => (issue.category === 'mechanical' || issue.category === 'confusable') && issue.replacements.length > 0,
  );

  return (
    <div className="stack" data-ready={checker.ready ? 'true' : 'false'}>
      <div className="card">
        <SourcePanel checker={checker} />

        <AllowList
          allowed={checker.allowed}
          draft={checker.allowDraft}
          disabled={!checker.ready || checker.busy}
          onDraft={checker.setAllowDraft}
          onAdd={checker.addAllowed}
          onRemove={checker.removeAllowed}
        />

        <p>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!checker.ready || checker.busy || text.trim() === ''}
            onClick={() => void checker.check()}
          >
            {checker.busy ? 'Checking…' : 'Check the text'}
          </button>
          {analysis?.issues.some((issue) => issue.category === 'spelling') && (
            <button type="button" className="btn btn--secondary" disabled={checker.busy} onClick={() => void checker.fixSpelling()}>
              Fix all spelling
            </button>
          )}
          {mechanics && (
            <button type="button" className="btn btn--secondary" disabled={checker.busy} onClick={() => void checker.fixMechanical()}>
              Fix all mechanical
            </button>
          )}
        </p>
      </div>

      <p className="status" role="status" aria-live="polite">
        {phase === 'idle' && !text && 'No text yet. Paste something to check.'}
        {phase === 'idle' && text && 'Ready to check.'}
        {phase === 'working' && 'Loading the dictionary and reading the text…'}
        {phase === 'done' && analysis && `Found ${analysis.issues.length} issue${analysis.issues.length === 1 ? '' : 's'}.`}
        {phase === 'error' && 'The text was not checked. The reason is below.'}
      </p>

      {checker.notice && <p className="field__hint">{checker.notice}</p>}
      {checker.error && (
        <div className="note note--danger">
          <h2>What happened</h2>
          <p>{checker.error}</p>
        </div>
      )}

      {analysis && (
        <ResultPanel
          analysis={analysis}
          score={checker.score}
          onApply={(issue, replacement) => void checker.apply(issue, replacement)}
          onCopy={() => void checker.copy()}
          onSave={checker.save}
        />
      )}
    </div>
  );
}
