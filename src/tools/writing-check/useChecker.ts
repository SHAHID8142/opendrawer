// SPDX-License-Identifier: AGPL-3.0-or-later
// The state machine behind writing-check: text, language, the checks, the fixes and the allow list.
// Kept out of the component so the UI file reads as layout rather than bookkeeping.

import { useEffect, useRef, useState } from 'react';
import { bytesToBlob } from '../../lib/blob';
import { downloadBlob } from '../../lib/download';
import { analyzeWriting, type Analysis, type TextFetcher } from './analysis';
import { applyClearFixes, type RuleIssue } from './rules';

export type Phase = 'idle' | 'working' | 'done' | 'error';

// The dictionary is a static file from this origin, so the fetch cannot carry the text anywhere.
const fetcher: TextFetcher = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error('dictionary fetch failed');
  return response.text();
};

export interface Checker {
  text: string;
  language: string;
  phase: Phase;
  analysis: Analysis | null;
  error: string | null;
  notice: string;
  allowed: string[];
  allowDraft: string;
  ready: boolean;
  busy: boolean;
  score: number | null;
  fileRef: React.RefObject<HTMLInputElement | null>;
  editText: (value: string) => void;
  chooseLanguage: (value: string) => void;
  setAllowDraft: (value: string) => void;
  clearText: () => void;
  check: (value?: string, allow?: string[]) => Promise<void>;
  addAllowed: () => void;
  removeAllowed: (word: string) => void;
  apply: (issue: RuleIssue, replacement: string) => Promise<void>;
  fixSpelling: () => Promise<void>;
  fixMechanical: () => Promise<void>;
  loadFile: (file: File) => Promise<void>;
  copy: () => Promise<void>;
  save: () => void;
}

export function useChecker(): Checker {
  const [text, setText] = useState('');
  const [language, setLanguage] = useState('en-US');
  const [phase, setPhase] = useState<Phase>('idle');
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [allowed, setAllowed] = useState<string[]>([]);
  const [allowDraft, setAllowDraft] = useState('');
  const [ready, setReady] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => setReady(true), []);

  const busy = phase === 'working';
  const score = analysis ? Math.max(0, 100 - analysis.issues.filter((i) => i.severity !== 'info').length * 4) : null;

  async function check(value = text, allow = allowed) {
    setPhase('working');
    setError(null);
    setNotice('');
    try {
      const result = await analyzeWriting(value, language, fetcher, allow);
      if (!result.ok) {
        setError(result.message);
        setPhase('error');
        return;
      }
      setAnalysis(result.analysis);
      setPhase('done');
    } catch {
      setError('The text could not be checked.');
      setPhase('error');
    }
  }

  function resetTo(nextText: string) {
    setText(nextText);
    setAnalysis(null);
    setPhase('idle');
    setError(null);
  }

  function editText(value: string) {
    resetTo(value);
    setNotice('');
  }

  function chooseLanguage(value: string) {
    setLanguage(value);
    setAnalysis(null);
    setPhase('idle');
  }

  function addAllowed() {
    const words = allowDraft
      .split(/[,\n]/)
      .map((word) => word.trim())
      .filter(Boolean);
    setAllowDraft('');
    if (words.length === 0) return;
    const next = [...allowed];
    for (const word of words) {
      if (!next.some((entry) => entry.toLocaleLowerCase() === word.toLocaleLowerCase())) next.push(word);
    }
    setAllowed(next);
    if (analysis) void check(text, next);
  }

  function removeAllowed(word: string) {
    const next = allowed.filter((entry) => entry !== word);
    setAllowed(next);
    if (analysis) void check(text, next);
  }

  async function apply(issue: RuleIssue, replacement: string) {
    const next = text.slice(0, issue.from) + replacement + text.slice(issue.to);
    setText(next);
    await check(next);
  }

  /** Fixes run from the end of the text backwards so earlier offsets stay valid. */
  async function fixSpelling() {
    if (!analysis) return;
    const spelling = analysis.issues.filter((issue) => issue.category === 'spelling');
    let next = text;
    for (const issue of spelling.slice().sort((a, b) => b.from - a.from)) {
      const replacement = issue.replacements[0];
      if (replacement === undefined) continue;
      next = next.slice(0, issue.from) + replacement + next.slice(issue.to);
    }
    setText(next);
    await check(next);
    setNotice(`Applied ${spelling.length} spelling fix${spelling.length === 1 ? '' : 'es'}.`);
  }

  async function fixMechanical() {
    if (!analysis) return;
    const candidates = analysis.issues.filter(
      (issue) => issue.category === 'mechanical' || issue.category === 'confusable',
    );
    const { text: next, applied } = applyClearFixes(text, candidates);
    setText(next);
    await check(next);
    setNotice(`Applied ${applied} mechanical fix${applied === 1 ? '' : 'es'}.`);
  }

  async function loadFile(file: File) {
    resetTo(await file.text());
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Copied to the clipboard.');
    } catch {
      setNotice('Your browser blocked the clipboard; select the text and copy it.');
    }
  }

  function save() {
    downloadBlob(bytesToBlob(new TextEncoder().encode(text), 'text/plain;charset=utf-8'), 'checked-text.txt');
  }

  return {
    text,
    language,
    phase,
    analysis,
    error,
    notice,
    allowed,
    allowDraft,
    ready,
    busy,
    score,
    fileRef,
    editText,
    chooseLanguage,
    setAllowDraft,
    clearText: () => resetTo(''),
    check,
    addAllowed,
    removeAllowed,
    apply,
    fixSpelling,
    fixMechanical,
    loadFile,
    copy,
    save,
  };
}
