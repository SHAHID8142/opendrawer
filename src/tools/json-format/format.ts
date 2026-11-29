// SPDX-License-Identifier: AGPL-3.0-or-later
// json-format: parse, pretty-print or minify JSON and report where a broken document
// fails. Pure, so the parser behaviour is unit-tested without a browser.

import { findJsonSyntaxError, lineAndColumn } from './validate.ts';

/** Refuse absurd inputs before they can freeze the tab; 5 M characters is ~5 MB of text. */
export const MAX_JSON_CHARS = 5_000_000;

export type JsonIndent = 0 | 2 | 4 | 'tab';

export interface JsonOptions {
  indent: JsonIndent;
  /** Sort object keys alphabetically at every depth. */
  sortKeys: boolean;
}

export interface JsonStats {
  /** Number of object keys (array indexes are not counted). */
  keys: number;
  /** Nesting depth of the deepest container. */
  depth: number;
}

export type JsonOutcome =
  | { ok: true; text: string; stats: JsonStats }
  | { ok: false; message: string };

function countKeys(value: unknown): number {
  if (Array.isArray(value)) return value.reduce<number>((sum, item) => sum + countKeys(item), 0);
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.length + entries.reduce<number>((sum, [, item]) => sum + countKeys(item), 0);
  }
  return 0;
}

function depthOf(value: unknown): number {
  if (Array.isArray(value)) {
    return 1 + value.reduce<number>((max, item) => Math.max(max, depthOf(item)), 0);
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.values(value as Record<string, unknown>);
    return 1 + entries.reduce<number>((max, item) => Math.max(max, depthOf(item)), 0);
  }
  return 0;
}

/** Rebuilds the value with sorted keys; arrays keep their order. */
function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value !== null && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) sorted[key] = sortDeep(source[key]);
    return sorted;
  }
  return value;
}

/**
 * Turns a JSON parse error into a line and column. JSON.parse itself reports no position in
 * current V8, so the document is scanned for the first fault and that offset is reported.
 */
function describeParseError(input: string, fallback: string): string {
  const found = findJsonSyntaxError(input);
  if (!found) return `That is not valid JSON. The parser said: ${fallback}`;
  const { line, column } = lineAndColumn(input, found.index);
  return `That is not valid JSON: line ${line}, column ${column} — ${found.reason}.`;
}

export function formatJson(input: string, options: JsonOptions): JsonOutcome {
  if (input.trim() === '') return { ok: false, message: 'Paste or open a JSON document first.' };
  if (input.length > MAX_JSON_CHARS) {
    return {
      ok: false,
      message: `That document is ${input.length.toLocaleString('en-US')} characters. This formatter stops at ${MAX_JSON_CHARS.toLocaleString('en-US')}.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return { ok: false, message: describeParseError(input, message) };
  }

  const value = options.sortKeys ? sortDeep(parsed) : parsed;
  const spacing = options.indent === 0 ? undefined : options.indent === 'tab' ? '\t' : options.indent;
  const text = JSON.stringify(value, null, spacing) ?? '';
  return { ok: true, text, stats: { keys: countKeys(value), depth: depthOf(value) } };
}
