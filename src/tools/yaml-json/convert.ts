// SPDX-License-Identifier: AGPL-3.0-or-later
// YAML and JSON in both directions through js-yaml (MIT). Errors keep their line number, because
// "invalid YAML" without a line is useless when a config is 400 lines long.

import { load, dump, YAMLException } from 'js-yaml';

export type ConversionResult =
  | { ok: true; text: string; lines: number; keys: number }
  | { ok: false; message: string };

/** Guards the tab: a config file this big is a machine job, not an editor job. */
export const MAX_CHARS = 4_000_000;

function countKeys(value: unknown): number {
  if (Array.isArray(value)) return value.reduce<number>((sum, item) => sum + countKeys(item), 0);
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).reduce((sum, [, item]) => sum + 1 + countKeys(item), 0);
  }
  return 0;
}

export function yamlToJson(yaml: string, indent = 2): ConversionResult {
  if (yaml.trim() === '') return { ok: false, message: 'Paste some YAML or open a .yaml file first.' };
  if (yaml.length > MAX_CHARS) return { ok: false, message: `That document is over ${MAX_CHARS.toLocaleString('en-US')} characters; split it first.` };
  // A file of comments and blank lines is valid YAML with no value; js-yaml throws on it.
  const meaningful = yaml
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.trim().startsWith('#'))
    .join('');
  if (meaningful === '') {
    const text = 'null';
    return { ok: true, text, lines: 1, keys: 0 };
  }

  let value: unknown;
  try {
    value = load(yaml, { json: false });
  } catch (error) {
    if (error instanceof YAMLException) {
      const line = error.mark ? error.mark.line + 1 : null;
      const column = error.mark ? error.mark.column + 1 : null;
      const where = line === null ? '' : ` on line ${line}${column === null ? '' : `, column ${column}`}`;
      return { ok: false, message: `That YAML could not be parsed${where}: ${error.reason ?? error.message}` };
    }
    return { ok: false, message: 'That YAML could not be parsed.' };
  }
  const text = JSON.stringify(value ?? null, null, Math.min(8, Math.max(0, indent)));
  return { ok: true, text, lines: text.split('\n').length, keys: countKeys(value) };
}

export function jsonToYaml(json: string, indent = 2): ConversionResult {
  if (json.trim() === '') return { ok: false, message: 'Paste some JSON or open a .json file first.' };
  if (json.length > MAX_CHARS) return { ok: false, message: `That document is over ${MAX_CHARS.toLocaleString('en-US')} characters; split it first.` };
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    const detail = error instanceof Error ? error.message : '';
    return { ok: false, message: `That is not valid JSON${detail === '' ? '.' : `: ${detail}`}` };
  }
  // No line wrapping (a wrapped YAML file is harder to diff) and no anchors (they confuse readers).
  const text = dump(value, { indent: Math.min(8, Math.max(1, indent)), lineWidth: -1, noRefs: true, sortKeys: false });
  return { ok: true, text, lines: text.split('\n').length, keys: countKeys(value) };
}
