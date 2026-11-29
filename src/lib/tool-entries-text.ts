// SPDX-License-Identifier: AGPL-3.0-or-later
// Text and data tools. Split from the editing catalogue to keep files small.

import type { ToolEntry } from './tools';

export const textTools: ToolEntry[] = [
  {
    id: 'json-format',
    name: 'JSON formatter',
    category: 'Text & data',
    group: 'Convert',
    accent: 'textdata',
    short: 'Pretty-print, minify, validate.',
    blurb:
      'Format or minify JSON, sort keys and get the exact line and column where a broken document stops parsing.',
    status: 'live',
  },
  {
    id: 'csv-json',
    name: 'CSV to JSON',
    category: 'Text & data',
    group: 'Convert',
    accent: 'textdata',
    short: 'Tables to records and back.',
    blurb:
      'Convert CSV into JSON records or JSON records into a CSV file, with comma, semicolon and tab separators.',
    status: 'live',
  },
  {
    id: 'writing-check',
    name: 'Writing check',
    category: 'Text & data',
    group: 'Edit',
    accent: 'textdata',
    short: 'Spelling and copy rules, offline.',
    blurb:
      'Check spelling against a local Hunspell dictionary and catch repetition, spacing and common confusions.',
    status: 'live',
  },
  {
    id: 'text-transform',
    name: 'Text transform',
    category: 'Text & data',
    group: 'Edit',
    accent: 'textdata',
    short: 'Case, lines and find-and-replace.',
    blurb: 'Change case, tidy, sort, dedupe and replace text locally, with one-step undo.',
    status: 'live',
  },
  {
    id: 'text-statistics',
    name: 'Text statistics',
    category: 'Text & data',
    group: 'Inspect',
    accent: 'textdata',
    short: 'Word counts and readability scores.',
    blurb: 'Count words, sentences and syllables, estimate reading time and compute Flesch readability locally.',
    status: 'live',
  },
  {
    id: 'text-diff',
    name: 'Text diff',
    category: 'Text & data',
    group: 'Inspect',
    accent: 'textdata',
    short: 'Compare two drafts line by line.',
    blurb: 'See added and removed lines between two text versions and download a .diff file, locally.',
    status: 'live',
  },
  {
    id: 'image-to-text',
    name: 'Image to text',
    category: 'Text & data',
    group: 'Convert',
    accent: 'textdata',
    short: 'Read text from an image.',
    blurb: 'Turn a screenshot, receipt or photo into editable text with a self-hosted English OCR model.',
    status: 'live',
  },
];
