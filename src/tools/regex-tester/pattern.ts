// SPDX-License-Identifier: AGPL-3.0-or-later
// Pure regex work for regex-tester: compile with errors as values, collect matches, and build the
// replacement preview. No DOM, so the same code runs in node tests.

export type Flags = { g: boolean; i: boolean; m: boolean; s: boolean; u: boolean };

export const FLAG_LABELS: Array<{ key: keyof Flags; letter: string; label: string }> = [
  { key: 'g', letter: 'g', label: 'Every match' },
  { key: 'i', letter: 'i', label: 'Ignore case' },
  { key: 'm', letter: 'm', label: 'Anchors per line' },
  { key: 's', letter: 's', label: 'Dot matches newlines' },
  { key: 'u', letter: 'u', label: 'Unicode' },
];

export type CompileResult = { ok: true; re: RegExp } | { ok: false; message: string };

export type MatchRow = {
  index: number;
  text: string;
  line: number;
  groups: Array<{ name: string; value: string | undefined }>;
};

export type MatchResult =
  | { ok: true; rows: MatchRow[]; truncated: boolean }
  | { ok: false; message: string };

export const MAX_TEXT = 1_000_000;
export const MAX_MATCHES = 500;

export function flagsToString(flags: Flags): string {
  return FLAG_LABELS.filter((flag) => flags[flag.key])
    .map((flag) => flag.letter)
    .join('');
}

/** Compiles the pattern, turning a syntax error into a readable sentence rather than a thrown error. */
export function compile(pattern: string, flags: Flags): CompileResult {
  if (pattern === '') return { ok: false, message: 'Type a pattern to search for.' };
  try {
    return { ok: true, re: new RegExp(pattern, flagsToString(flags)) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Browsers word these differently; keep their sentence but drop the "Invalid regular expression:".
    return { ok: false, message: message.replace(/^Invalid regular expression:\s*/i, '') };
  }
}

function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) if (text[i] === '\n') line += 1;
  return line;
}

/** Lists matches with their groups. Without the global flag only the first match is reported. */
export function findMatches(pattern: string, text: string, flags: Flags, limit = MAX_MATCHES): MatchResult {
  if (text === '') return { ok: false, message: 'Paste or type some text to search.' };
  if (text.length > MAX_TEXT) {
    return { ok: false, message: `This text is longer than ${MAX_TEXT.toLocaleString('en')} characters. Use a smaller excerpt.` };
  }
  const compiled = compile(pattern, flags);
  if (!compiled.ok) return compiled;

  const rows: MatchRow[] = [];
  let truncated = false;
  // matchAll requires the global flag; without g the caller still wants one row, so the loop breaks.
  for (const match of text.matchAll(new RegExp(compiled.re.source, flagsToString({ ...flags, g: true })))) {
    if (rows.length >= limit) {
      truncated = true;
      break;
    }
    const groups = (match.slice(1) as Array<string | undefined>).map((value, i) => ({
      name: `$${i + 1}`,
      value,
    }));
    rows.push({ index: match.index ?? 0, text: match[0], line: lineOf(text, match.index ?? 0), groups });
    if (!flags.g) break;
  }
  return { ok: true, rows, truncated };
}

export type ReplaceResult = { ok: true; text: string; count: number } | { ok: false; message: string };

/** Applies `replacement`, which may use $1, $<name> and the usual $& expansions. */
export function replaceAll(pattern: string, text: string, flags: Flags, replacement: string): ReplaceResult {
  const compiled = compile(pattern, flags);
  if (!compiled.ok) return compiled;
  try {
    const re = new RegExp(compiled.re.source, flagsToString({ ...flags, g: true }));
    let count = 0;
    const out = text.replace(re, (...args) => {
      count += 1;
      const whole = String(args[0]);
      // The last two arguments are the offset and the input; everything before is groups.
      const groups = args.slice(1, -2) as Array<string | undefined>;
      return expandBackreferences(replacement, whole, groups);
    });
    return { ok: true, text: out, count };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

/** Expands $&, $1..$99 and $$ by hand so the engine stays pure and testable. */
export function expandBackreferences(template: string, whole: string, groups: Array<string | undefined>): string {
  let out = '';
  for (let i = 0; i < template.length; i += 1) {
    const char = template[i];
    if (char !== '$' || i === template.length - 1) {
      out += char;
      continue;
    }
    const next = template[i + 1];
    if (next === '$') {
      out += '$';
      i += 1;
      continue;
    }
    if (next === '&') {
      out += whole;
      i += 1;
      continue;
    }
    const two = template.slice(i + 1, i + 3);
    const twoDigit = /^\d{2}$/.test(two) ? Number(two) : NaN;
    if (Number.isInteger(twoDigit) && twoDigit >= 1 && twoDigit <= groups.length) {
      out += groups[twoDigit - 1] ?? '';
      i += 2;
      continue;
    }
    if (/^[1-9]$/.test(next) && Number(next) <= groups.length) {
      out += groups[Number(next) - 1] ?? '';
      i += 1;
      continue;
    }
    out += char;
  }
  return out;
}
