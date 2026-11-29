// SPDX-License-Identifier: AGPL-3.0-or-later
// A strict JSON scanner that reports where a document stops being valid. JSON.parse throws
// without a position in current V8, and "line 3, column 7" is what a person needs.

export interface JsonSyntaxError {
  /** Character offset of the first fault. */
  index: number;
  /** What the scanner expected there, in plain words. */
  reason: string;
}

const WHITESPACE = new Set([' ', '\t', '\n', '\r']);
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

class Scanner {
  index = 0;
  private readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  get done(): boolean {
    return this.index >= this.text.length;
  }

  peek(): string {
    return this.text[this.index] ?? '';
  }

  skipWhitespace(): void {
    while (!this.done && WHITESPACE.has(this.peek())) this.index += 1;
  }

  /** Returns the failure reason, or null when the string literal is well formed. */
  scanString(): string | null {
    this.index += 1;
    while (!this.done) {
      const char = this.peek();
      if (char === '"') {
        this.index += 1;
        return null;
      }
      if (char === '\\') {
        const escape = this.text[this.index + 1] ?? '';
        if (!'"\\/bfnrtu'.includes(escape) || escape === '') {
          return 'a backslash must start a valid escape';
        }
        if (escape === 'u') {
          const hex = this.text.slice(this.index + 2, this.index + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return '\\u must be followed by four hex digits';
          this.index += 6;
          continue;
        }
        this.index += 2;
        continue;
      }
      if (char.charCodeAt(0) < 0x20) return 'a control character cannot appear inside a string';
      this.index += 1;
    }
    return 'a string is never closed';
  }

  scanNumber(): string | null {
    NUMBER.lastIndex = this.index;
    const match = NUMBER.exec(this.text);
    if (!match) return 'that is not a valid number';
    this.index += match[0].length;
    return null;
  }

  scanLiteral(word: string): string | null {
    if (!this.text.startsWith(word, this.index)) return `expected ${word}`;
    this.index += word.length;
    return null;
  }
}

function scanValue(scanner: Scanner, depth: number): string | null {
  if (depth > 512) return 'the document nests more than 512 levels deep';
  scanner.skipWhitespace();
  const char = scanner.peek();
  if (scanner.done) return 'the document ends where a value was expected';
  if (char === '{') return scanObject(scanner, depth);
  if (char === '[') return scanArray(scanner, depth);
  if (char === '"') return scanner.scanString();
  if (char === 't') return scanner.scanLiteral('true');
  if (char === 'f') return scanner.scanLiteral('false');
  if (char === 'n') return scanner.scanLiteral('null');
  if (char === '-' || (char >= '0' && char <= '9')) return scanner.scanNumber();
  return `unexpected ${char === "'" ? 'single quote' : `character ${JSON.stringify(char)}`} where a value was expected`;
}

function scanObject(scanner: Scanner, depth: number): string | null {
  scanner.index += 1;
  scanner.skipWhitespace();
  if (scanner.peek() === '}') {
    scanner.index += 1;
    return null;
  }
  for (;;) {
    scanner.skipWhitespace();
    if (scanner.peek() !== '"') return 'an object key must be a double-quoted string';
    const keyError = scanner.scanString();
    if (keyError) return keyError;
    scanner.skipWhitespace();
    if (scanner.peek() !== ':') return "a key must be followed by ':'";
    scanner.index += 1;
    const valueError = scanValue(scanner, depth + 1);
    if (valueError) return valueError;
    scanner.skipWhitespace();
    const next = scanner.peek();
    if (next === ',') {
      scanner.index += 1;
      continue;
    }
    if (next === '}') {
      scanner.index += 1;
      return null;
    }
    return "expected ',' or '}' after an object value";
  }
}

function scanArray(scanner: Scanner, depth: number): string | null {
  scanner.index += 1;
  scanner.skipWhitespace();
  if (scanner.peek() === ']') {
    scanner.index += 1;
    return null;
  }
  for (;;) {
    const valueError = scanValue(scanner, depth + 1);
    if (valueError) return valueError;
    scanner.skipWhitespace();
    const next = scanner.peek();
    if (next === ',') {
      scanner.index += 1;
      continue;
    }
    if (next === ']') {
      scanner.index += 1;
      return null;
    }
    return "expected ',' or ']' after an array value";
  }
}

/** Finds the first place a document stops being valid JSON, with its character offset. */
export function findJsonSyntaxError(text: string): JsonSyntaxError | null {
  const scanner = new Scanner(text);
  scanner.skipWhitespace();
  if (scanner.done) return { index: 0, reason: 'the document is empty' };
  const reason = scanValue(scanner, 0);
  if (reason) return { index: scanner.index, reason };
  scanner.skipWhitespace();
  if (!scanner.done) return { index: scanner.index, reason: 'unexpected text after the end of the document' };
  return null;
}

/** Line and column (both 1-based) for a character offset. */
export function lineAndColumn(text: string, index: number): { line: number; column: number } {
  const before = text.slice(0, Math.max(0, index));
  const line = before.split('\n').length;
  const column = index - before.lastIndexOf('\n');
  return { line, column };
}
