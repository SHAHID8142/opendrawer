// SPDX-License-Identifier: AGPL-3.0-or-later
// password-generator: random passwords from the browser's own CSPRNG, with an honest
// estimate of how much guessing the result would take. Nothing is stored or sent.

export interface PasswordOptions {
  length: number;
  lowercase: boolean;
  uppercase: boolean;
  digits: boolean;
  symbols: boolean;
  /** Drop characters that are easy to confuse: l I 1 O 0 o. */
  avoidAmbiguous: boolean;
  /** How many separate passwords to make. */
  count: number;
}

export const SETS = {
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!#$%&*+-=?@^_~',
} as const;

const AMBIGUOUS = new Set('lI1O0o');

export const MIN_LENGTH = 8;
export const MAX_LENGTH = 128;
export const MAX_COUNT = 20;

export type PasswordOutcome =
  | { ok: true; passwords: string[]; alphabetSize: number; bits: number }
  | { ok: false; message: string };

/** The characters this option set can produce. */
export function alphabetFor(options: PasswordOptions): string {
  let alphabet = '';
  if (options.lowercase) alphabet += SETS.lowercase;
  if (options.uppercase) alphabet += SETS.uppercase;
  if (options.digits) alphabet += SETS.digits;
  if (options.symbols) alphabet += SETS.symbols;
  if (options.avoidAmbiguous) alphabet = [...alphabet].filter((char) => !AMBIGUOUS.has(char)).join('');
  return alphabet;
}

/** Uniform random index in [0, bound) using rejection sampling, so no modulo bias. */
function randomIndex(bound: number, random: () => number): number {
  const limit = Math.floor(0x100000000 / bound) * bound;
  for (;;) {
    const value = Math.floor(random() * 0x100000000);
    if (value < limit) return value % bound;
  }
}

/**
 * Builds passwords from `alphabet`, guaranteeing at least one character from every chosen
 * set when there is room for it. Shuffling uses the same CSPRNG.
 */
export function generatePasswords(
  options: PasswordOptions,
  random: () => number = defaultRandom,
): PasswordOutcome {
  const alphabet = alphabetFor(options);
  if (alphabet.length === 0) return { ok: false, message: 'Choose at least one kind of character.' };
  if (!Number.isInteger(options.length) || options.length < MIN_LENGTH || options.length > MAX_LENGTH) {
    return { ok: false, message: `Pick a length from ${MIN_LENGTH} to ${MAX_LENGTH} characters.` };
  }
  if (!Number.isInteger(options.count) || options.count < 1 || options.count > MAX_COUNT) {
    return { ok: false, message: `Pick a quantity from 1 to ${MAX_COUNT}.` };
  }

  const required: string[] = [];
  for (const [name, set] of Object.entries(SETS)) {
    if (!options[name as keyof typeof SETS]) continue;
    const usable = options.avoidAmbiguous ? [...set].filter((char) => !AMBIGUOUS.has(char)) : [...set];
    if (usable.length > 0) required.push(usable[randomIndex(usable.length, random)]!);
  }

  const passwords: string[] = [];
  for (let index = 0; index < options.count; index += 1) {
    const chars = [...required];
    while (chars.length < options.length) chars.push(alphabet[randomIndex(alphabet.length, random)]!);
    // Fisher–Yates so the guaranteed characters are not always at the front.
    for (let position = chars.length - 1; position > 0; position -= 1) {
      const swap = randomIndex(position + 1, random);
      [chars[position], chars[swap]] = [chars[swap]!, chars[position]!];
    }
    passwords.push(chars.join(''));
  }

  const bits = options.length * Math.log2(alphabet.length);
  return { ok: true, passwords, alphabetSize: alphabet.length, bits };
}

function defaultRandom(): number {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return (buffer[0] ?? 0) / 0x100000000;
}

/** Rough strength wording from the entropy estimate; deliberately conservative. */
export function strengthLabel(bits: number): string {
  if (bits < 40) return 'Weak: minutes to hours for an attacker with a fast machine';
  if (bits < 60) return 'Fair: weeks to months';
  if (bits < 80) return 'Strong: years with current hardware';
  return 'Very strong: beyond practical guessing';
}
