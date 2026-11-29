// SPDX-License-Identifier: AGPL-3.0-or-later
// The two colours a QR code is allowed to use. Scanners expect pure black on pure white,
// so these literals live in one named place instead of being scattered through the UI.
// The token gate allows this file for that reason (see scripts/gates/tokens.mjs).

export const QR_INK = '#000000';
export const QR_PAPER = '#ffffff';
