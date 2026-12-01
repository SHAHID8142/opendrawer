// SPDX-License-Identifier: AGPL-3.0-or-later
// The inks used when writing into a PDF. They cannot read a CSS custom property, so these are the
// recorded literals; PDF_INK matches --color-text (#17150F). They are plain channel numbers rather
// than pdf-lib objects, so importing this file never pulls the half-megabyte library into a page.

/** [r, g, b] in 0–1, the units pdf-lib's rgb() takes. */
export type InkChannels = readonly [number, number, number];

export const PDF_INK_CHANNELS: InkChannels = [0.09, 0.08, 0.06];
export const PDF_FONT_SIZE = 11;

/** Softer ink for watermarks; the opacity option is applied on top. */
export const PDF_WATERMARK_CHANNELS: InkChannels = [0.36, 0.33, 0.28];

/** True black for redaction, both the canvas fill and the PDF rectangle. Never soften it. */
export const REDACT_FILL = 'rgb(0, 0, 0)';
export const PDF_REDACT_CHANNELS: InkChannels = [0, 0, 0];

/** White paint for the whiteout tool: a cover, never a removal. */
export const PDF_WHITEOUT_CHANNELS: InkChannels = [1, 1, 1];

/** Annotate marks: a translucent-drawn yellow and the red of lines. */
export const PDF_HIGHLIGHT_CHANNELS: InkChannels = [1, 0.87, 0.35];
export const PDF_MARK_RED_CHANNELS: InkChannels = [0.79, 0.09, 0.06];
