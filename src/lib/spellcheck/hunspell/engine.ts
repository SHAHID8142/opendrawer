// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Hunspell-compatible checker.
 *
 * Design notes that matter for correctness:
 *
 * - **Affix checking, not affix expansion.** A dictionary is stored as stems plus affix rules and
 *   a candidate word is matched by stripping known affixes. Expanding every stem into every
 *   inflected form up front costs tens of megabytes on a phone; stripping costs a few string
 *   operations per word.
 * - **Single-character interned flags.** `FlagCodec` turns each flag into one private-use code
 *   unit, so a word entry's flags are a short string rather than an array.
 * - **Bounded suggestion search.** Suggestions use Damerau-Levenshtein against length-bucketed
 *   stems and then re-inflect the nearest stems, which finds `writing` for `writting` without
 *   scanning every possible inflected form of the dictionary.
 *
 * Known limitation, stated in the docs: two-level affix chains driven by continuation classes
 * inside a single word (Hunspell's `continuation` flags) and compound rules are implemented for
 * the common cross-product case only. The bundled dictionaries' everyday vocabulary does not
 * depend on them, and numbers (the main compound users) are excluded by the number filter.
 */

import { comparisonForm, dictionaryForm } from '../unicode.ts';
import type { AffixFile, AffixRule } from '../types.ts';
import { compileCondition } from './aff.ts';
import type { FlagCodec } from './aff.ts';

interface RuleMatcher {
  rule: AffixRule;
  condition: RegExp | null;
}

export interface DictionarySource {
  id: string;
  affix: AffixFile;
  codec: FlagCodec;
  words: Map<string, string>;
}

export interface SuggestionCandidate {
  value: string;
  reason: string;
  distance: number;
  order: number;
}

const MAX_SUGGESTIONS = 8;
const MAX_NEAR_STEMS = 400;
const MAX_FORMS_PER_STEM = 40;

export class HunspellEngine {
  readonly id: string;
  private readonly affix: AffixFile;
  private readonly codec: FlagCodec;
  private readonly words: Map<string, string>;
  private readonly stems: string[];
  private readonly byLength = new Map<number, number[]>();
  private readonly suffixByLastChar = new Map<string, RuleMatcher[]>();
  private readonly prefixByFirstChar = new Map<string, RuleMatcher[]>();
  private readonly suffixRules: RuleMatcher[];
  private readonly prefixRules: RuleMatcher[];

  constructor(source: DictionarySource) {
    this.id = source.id;
    this.affix = source.affix;
    this.codec = source.codec;
    this.words = source.words;
    this.stems = [...source.words.keys()];
    this.stems.forEach((stem, index) => {
      const bucket = this.byLength.get(stem.length);
      if (bucket === undefined) this.byLength.set(stem.length, [index]);
      else bucket.push(index);
    });

    this.suffixRules = this.affix.suffixes
      .filter((rule) => rule.affix !== '')
      .map((rule) => ({ rule, condition: compileCondition(rule, 'suffix') }));
    this.prefixRules = this.affix.prefixes
      .filter((rule) => rule.affix !== '')
      .map((rule) => ({ rule, condition: compileCondition(rule, 'prefix') }));

    for (const matcher of this.suffixRules) {
      const key = matcher.rule.affix.slice(-1);
      const list = this.suffixByLastChar.get(key);
      if (list === undefined) this.suffixByLastChar.set(key, [matcher]);
      else list.push(matcher);
    }
    for (const matcher of this.prefixRules) {
      const key = matcher.rule.affix.slice(0, 1);
      const list = this.prefixByFirstChar.get(key);
      if (list === undefined) this.prefixByFirstChar.set(key, [matcher]);
      else list.push(matcher);
    }
  }

  get wordCount(): number {
    return this.words.size;
  }

  /** Normalise a token the way this dictionary expects before any comparison. */
  normalise(raw: string): string {
    let value = raw;
    for (const conversion of this.affix.iconv) {
      if (value.includes(conversion.from)) value = value.replaceAll(conversion.from, conversion.to);
    }
    if (this.affix.ignore !== '') {
      const ignore = new Set([...this.affix.ignore]);
      value = [...value].filter((char) => !ignore.has(char)).join('');
    }
    return dictionaryForm(value);
  }

  /** Presentation form for a suggestion. */
  present(value: string): string {
    let result = value;
    for (const conversion of this.affix.oconv) {
      if (result.includes(conversion.from)) result = result.replaceAll(conversion.from, conversion.to);
    }
    return comparisonForm(result);
  }

  /** True when `raw` is an accepted word, trying the usual case variants. */
  isAccepted(raw: string): boolean {
    const normalised = this.normalise(raw);
    if (normalised === '') return false;
    for (const variant of caseVariants(normalised)) {
      if (this.acceptable(variant) === 'accepted') return true;
    }
    return false;
  }

  private acceptable(word: string): 'accepted' | 'keepcase' | 'rejected' {
    const flags = this.words.get(word);
    if (flags !== undefined) {
      return this.flagsAcceptWord(flags);
    }
    if (this.hasAffixedForm(word)) return 'accepted';
    return 'rejected';
  }

  private flagsAcceptWord(flags: string): 'accepted' | 'keepcase' | 'rejected' {
    if (this.hasFlag(flags, this.affix.forbiddenWord)) return 'rejected';
    if (this.hasFlag(flags, this.affix.onlyInCompound)) return 'rejected';
    if (this.hasFlag(flags, this.affix.needAffix)) return 'rejected';
    if (this.hasFlag(flags, this.affix.keepCase)) return 'keepcase';
    return 'accepted';
  }

  private hasFlag(flags: string, flag: string): boolean {
    return flag !== '' && flags !== '' && flags.includes(flag);
  }

  private matchesCondition(matcher: RuleMatcher, stem: string): boolean {
    return matcher.condition === null || matcher.condition.test(stem);
  }

  private hasAffixedForm(word: string): boolean {
    // Suffix only. Indexed by the word's last character, which must equal the affix's last
    // character for the rule to apply at all.
    const suffixes = this.suffixByLastChar.get(word.slice(-1));
    if (suffixes !== undefined) {
      for (const matcher of suffixes) {
        const { rule } = matcher;
        if (!word.endsWith(rule.affix)) continue;
        if (word.length <= rule.affix.length) continue;
        const stem = word.slice(0, word.length - rule.affix.length) + rule.strip;
        const flags = this.words.get(stem);
        if (flags === undefined) continue;
        if (!this.hasFlag(flags, rule.flag)) continue;
        if (this.hasFlag(flags, this.affix.forbiddenWord)) continue;
        if (this.hasFlag(flags, this.affix.onlyInCompound)) continue;
        if (!this.matchesCondition(matcher, stem)) continue;
        return true;
      }
    }

    // Prefix only.
    const prefixes = this.prefixByFirstChar.get(word.slice(0, 1));
    if (prefixes !== undefined) {
      for (const matcher of prefixes) {
        const { rule } = matcher;
        if (!word.startsWith(rule.affix)) continue;
        if (word.length <= rule.affix.length) continue;
        const stem = rule.strip + word.slice(rule.affix.length);
        const flags = this.words.get(stem);
        if (flags === undefined) continue;
        if (!this.hasFlag(flags, rule.flag)) continue;
        if (this.hasFlag(flags, this.affix.forbiddenWord)) continue;
        if (this.hasFlag(flags, this.affix.onlyInCompound)) continue;
        if (!this.matchesCondition(matcher, stem)) continue;
        return true;
      }
    }

    // Prefix + suffix with the cross-product permission on both rules.
    if (prefixes !== undefined && word.length > 3) {
      for (const prefixMatcher of prefixes) {
        const prefix = prefixMatcher.rule;
        if (!prefix.crossProduct) continue;
        if (!word.startsWith(prefix.affix)) continue;
        const afterPrefix = prefix.strip + word.slice(prefix.affix.length);
        if (afterPrefix.length <= 1) continue;
        const suffixList = this.suffixByLastChar.get(afterPrefix.slice(-1));
        if (suffixList === undefined) continue;
        for (const suffixMatcher of suffixList) {
          const suffix = suffixMatcher.rule;
          if (!suffix.crossProduct) continue;
          if (!afterPrefix.endsWith(suffix.affix)) continue;
          if (afterPrefix.length <= suffix.affix.length) continue;
          const stem = afterPrefix.slice(0, afterPrefix.length - suffix.affix.length) + suffix.strip;
          const flags = this.words.get(stem);
          if (flags === undefined) continue;
          if (!this.hasFlag(flags, prefix.flag) || !this.hasFlag(flags, suffix.flag)) continue;
          if (this.hasFlag(flags, this.affix.forbiddenWord)) continue;
          if (this.hasFlag(flags, this.affix.onlyInCompound)) continue;
          if (!this.matchesCondition(prefixMatcher, stem)) continue;
          if (!this.matchesCondition(suffixMatcher, stem)) continue;
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Ranked replacements for a word the engine rejected.
   *
   * The order of the passes is also the order of trust: an explicit REP rule from the dictionary
   * beats a one-edit typo, which beats a two-edit typo.
   */
  suggest(raw: string, limit = MAX_SUGGESTIONS): SuggestionCandidate[] {
    const word = this.normalise(raw);
    if (word === '') return [];
    const found = new Map<string, SuggestionCandidate>();
    const lower = word.toLocaleLowerCase();

    const add = (value: string, reason: string, distance: number): void => {
      if (value === '' || value === word) return;
      const key = value.toLocaleLowerCase();
      const existing = found.get(key);
      if (existing !== undefined) {
        if (distance < existing.distance) {
          existing.distance = distance;
          existing.reason = reason;
        }
        return;
      }
      if (!this.isAccepted(value)) return;
      found.set(key, { value, reason, distance, order: found.size });
    };

    // 1. Dictionary replacement pairs, e.g. `shun` -> `tion`.
    for (const replacement of this.affix.replacements) {
      if (!word.includes(replacement.from)) continue;
      add(word.replace(replacement.from, replacement.to), 'common typing error', 0.4);
    }

    // 2. Equivalent character groups from MAP.
    for (const group of this.affix.maps) {
      for (const char of word) {
        if (!group.includes(char)) continue;
        for (const alternative of group) {
          if (alternative === char) continue;
          add(word.replace(char, alternative), 'similar letter', 0.6);
        }
      }
    }

    // 3. Capitalisation-only fixes (`tehran` -> `Tehran`, `PARIS` -> `Paris`).
    const capitalised = capitalise(word);
    if (capitalised !== word) add(capitalised, 'capitalisation', 0.2);
    if (lower !== word) add(lower, 'capitalisation', 0.3);

    // 4. Bounded edit-distance search over stems, then re-inflect the nearest ones.
    const threshold = word.length <= 4 ? 1 : 2;
    const nearStems: Array<{ stem: string; distance: number; index: number }> = [];
    for (let length = word.length - threshold; length <= word.length + threshold; length += 1) {
      const bucket = this.byLength.get(length);
      if (bucket === undefined) continue;
      for (const index of bucket) {
        const stem = this.stems[index] ?? '';
        const distance = damerauLevenshtein(lower, stem.toLocaleLowerCase(), threshold);
        if (distance > threshold) continue;
        nearStems.push({ stem, distance, index });
        if (nearStems.length > MAX_NEAR_STEMS) break;
      }
      if (nearStems.length > MAX_NEAR_STEMS) break;
    }
    nearStems.sort((a, b) => a.distance - b.distance || a.index - b.index);

    for (const near of nearStems.slice(0, 80)) {
      add(near.stem, this.caseReason(word, near.stem), near.distance);
      const flags = this.words.get(near.stem) ?? '';
      for (const form of this.inflectedForms(near.stem, flags)) {
        const distance = damerauLevenshtein(lower, form.toLocaleLowerCase(), threshold);
        if (distance <= threshold) add(form, this.caseReason(word, form), distance + 0.1);
      }
    }

    return [...found.values()]
      .sort((a, b) => a.distance - b.distance || a.order - b.order)
      .slice(0, limit)
      .map((candidate) => ({
        ...candidate,
        value: this.present(applyCase(word, candidate.value)),
      }));
  }

  private caseReason(original: string, candidate: string): string {
    if (original.toLocaleLowerCase() === candidate.toLocaleLowerCase() && original !== candidate) {
      return 'capitalisation';
    }
    return 'spelling';
  }

  /** Surface forms of a stem, limited so one odd word cannot dominate a scan. */
  private inflectedForms(stem: string, flags: string): string[] {
    const forms: string[] = [];
    if (flags === '') return forms;
    for (const matcher of this.suffixRules) {
      if (forms.length >= MAX_FORMS_PER_STEM) break;
      const { rule } = matcher;
      if (!this.hasFlag(flags, rule.flag)) continue;
      if (!this.matchesCondition(matcher, stem)) continue;
      if (!stem.endsWith(rule.strip)) continue;
      forms.push(stem.slice(0, stem.length - rule.strip.length) + rule.affix);
    }
    for (const matcher of this.prefixRules) {
      if (forms.length >= MAX_FORMS_PER_STEM) break;
      const { rule } = matcher;
      if (!this.hasFlag(flags, rule.flag)) continue;
      if (!this.matchesCondition(matcher, stem)) continue;
      if (!stem.startsWith(rule.strip)) continue;
      forms.push(rule.affix + stem.slice(rule.strip.length));
    }
    return forms;
  }
}

function caseVariants(word: string): string[] {
  const variants = [word];
  const lower = word.toLocaleLowerCase();
  if (lower !== word) variants.push(lower);
  const capitalised = capitalise(lower);
  if (capitalised !== word && capitalised !== lower) variants.push(capitalised);
  const upper = word.toLocaleUpperCase();
  if (upper !== word && upper !== lower && upper !== capitalised) variants.push(upper);
  return variants;
}

function capitalise(word: string): string {
  if (word === '') return word;
  return word.charAt(0).toLocaleUpperCase() + word.slice(1);
}

function applyCase(original: string, candidate: string): string {
  const upper = original.toLocaleUpperCase();
  if (original === upper && original !== original.toLocaleLowerCase()) {
    return candidate.toLocaleUpperCase();
  }
  if (original.charAt(0) === original.charAt(0).toLocaleUpperCase()) {
    return capitalise(candidate);
  }
  return candidate;
}

/**
 * Optimal string alignment distance with an upper bound.
 *
 * Returns `max + 1` as soon as the bound is exceeded, which is what keeps a scan over 90k stems
 * in single-digit milliseconds.
 */
export function damerauLevenshtein(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const previous: number[] = new Array(b.length + 1);
  const current: number[] = new Array(b.length + 1);
  const beforePrevious: number[] = new Array(b.length + 1);
  for (let column = 0; column <= b.length; column += 1) {
    previous[column] = column;
    beforePrevious[column] = 0;
  }
  for (let row = 1; row <= a.length; row += 1) {
    current[0] = row;
    let rowBest = current[0];
    for (let column = 1; column <= b.length; column += 1) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      let value = Math.min(
        (previous[column] ?? 0) + 1,
        (current[column - 1] ?? 0) + 1,
        (previous[column - 1] ?? 0) + cost,
      );
      if (
        row > 1 &&
        column > 1 &&
        a[row - 1] === b[column - 2] &&
        a[row - 2] === b[column - 1]
      ) {
        value = Math.min(value, (beforePrevious[column - 2] ?? 0) + 1);
      }
      current[column] = value;
      if (value < rowBest) rowBest = value;
    }
    if (rowBest > max) return max + 1;
    for (let column = 0; column <= b.length; column += 1) {
      beforePrevious[column] = previous[column] ?? 0;
      previous[column] = current[column] ?? 0;
    }
  }
  return previous[b.length] ?? max + 1;
}
