// SPDX-License-Identifier: AGPL-3.0-or-later
// Reed–Solomon arithmetic over GF(256) as QR codes define it (primitive 0x11d). Small,
// pure and unit-tested by decoding the finished codes.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

let value = 1;
for (let index = 0; index < 255; index += 1) {
  EXP[index] = value;
  LOG[value] = index;
  value <<= 1;
  if (value & 0x100) value ^= 0x11d;
}
for (let index = 255; index < 512; index += 1) EXP[index] = EXP[index - 255]!;

export function multiply(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a]! + LOG[b]!]!;
}

/** Generator polynomial for `degree` error-correction codewords, highest power first. */
export function generatorPolynomial(degree: number): number[] {
  let polynomial = [1];
  for (let index = 0; index < degree; index += 1) {
    const next = new Array<number>(polynomial.length + 1).fill(0);
    for (let position = 0; position < polynomial.length; position += 1) {
      next[position] ^= polynomial[position]!;
      next[position + 1] ^= multiply(polynomial[position]!, EXP[index]!);
    }
    polynomial = next;
  }
  return polynomial;
}

/** The error-correction codewords that follow `data` in one RS block. */
export function reedSolomon(data: number[], ecLength: number): number[] {
  const generator = generatorPolynomial(ecLength);
  const remainder = new Array<number>(data.length + ecLength).fill(0);
  data.forEach((byte, index) => {
    remainder[index] = byte;
  });
  for (let index = 0; index < data.length; index += 1) {
    const factor = remainder[index]!;
    if (factor === 0) continue;
    for (let position = 0; position < generator.length; position += 1) {
      remainder[index + position] ^= multiply(generator[position]!, factor);
    }
  }
  return remainder.slice(data.length);
}
