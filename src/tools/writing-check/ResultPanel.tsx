// SPDX-License-Identifier: AGPL-3.0-or-later
// The review half of writing-check: the summary, the issue list and the ways out of the page.
import type { Analysis } from './analysis';
import { IssuesList } from './IssuesList';
import type { RuleIssue } from './rules';

interface Props {
  analysis: Analysis;
  score: number | null;
  onApply: (issue: RuleIssue, replacement: string) => void;
  onCopy: () => void;
  onSave: () => void;
}

export function ResultPanel({ analysis, score, onApply, onCopy, onSave }: Props) {
  return (
    <section className="card stack" aria-labelledby="writing-result-heading">
      <h2 id="writing-result-heading">Review</h2>
      <p className="result-summary">
        <span>{analysis.issues.length} issues</span>
        <span>{score}/100 rough score</span>
        <span>{analysis.stats.words} words</span>
      </p>
      <p className="muted">A rule-based check, not a language model. A rough score is issue count, not a grade.</p>
      {analysis.issues.length === 0 ? (
        <p>No issues found by these rules. That is not a guarantee of perfect writing.</p>
      ) : (
        <IssuesList issues={analysis.issues} onApply={onApply} />
      )}
      <p>
        <button type="button" className="btn btn--secondary" onClick={onCopy}>
          Copy the text
        </button>
        <button type="button" className="btn btn--secondary" onClick={onSave}>
          Download as .txt
        </button>
      </p>
    </section>
  );
}
