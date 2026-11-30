// SPDX-License-Identifier: AGPL-3.0-or-later
// Text and data tools. Split from the editing catalogue to keep files small.

import type { ToolEntry } from './tools';

// Everyday calculators. They share one file because each entry is short; the code still
// lives in src/tools/<id>/ one folder per tool.
export const everydayTools: ToolEntry[] = [
  {
    id: 'unit-converter',
    name: 'Unit converter',
    category: 'Everyday',
    group: 'Convert',
    accent: 'everyday',
    short: 'Length, weight, volume, data.',
    blurb:
      'Convert between metric and imperial units of length, weight, volume, area, speed, time, data size and temperature.',
  },
  {
    id: 'date-calculator',
    name: 'Date calculator',
    category: 'Everyday',
    group: 'Convert',
    accent: 'everyday',
    short: 'Days between dates, shifts.',
    blurb:
      'Count the days, weekdays and calendar months between two dates, or shift a date by years, months and weeks.',
  },
  {
    id: 'time-zone',
    name: 'Time zone converter',
    category: 'Everyday',
    group: 'Convert',
    accent: 'everyday',
    short: 'One time, two cities.',
    blurb:
      'Convert a date and time between two time zones, with daylight saving applied for that exact date.',
  },
  {
    id: 'loan-calculator',
    name: 'Loan calculator',
    category: 'Everyday',
    group: 'Convert',
    accent: 'everyday',
    short: 'Monthly payment and interest.',
    blurb:
      'Work out the monthly payment, total interest and yearly balance of a fixed-rate loan or mortgage.',
  },
  {
    id: 'bmi-calculator',
    name: 'BMI calculator',
    category: 'Everyday',
    group: 'Convert',
    accent: 'everyday',
    short: 'Index, band, healthy range.',
    blurb:
      'Calculate body mass index in metric or imperial units with the WHO band and the healthy weight range for that height.',
  },
  {
    id: 'tip-calculator',
    name: 'Tip calculator',
    category: 'Everyday',
    group: 'Convert',
    accent: 'everyday',
    short: 'Tip, total, split, rounding.',
    blurb:
      'Add a tip percentage, split the bill between any number of people and round each share up if you want.',
  },
  {
    id: 'password-generator',
    name: 'Password generator',
    category: 'Everyday',
    group: 'Create',
    accent: 'everyday',
    short: 'Random passwords, nothing stored.',
    blurb:
      'Generate random passwords from the browser’s cryptographic generator, choose the character sets and copy them without storing a thing.',
  },
];

// Text and data tools, one entry per tool.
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
  },
  {
    id: 'text-transform',
    name: 'Text transform',
    category: 'Text & data',
    group: 'Edit',
    accent: 'textdata',
    short: 'Case, lines and find-and-replace.',
    blurb: 'Change case, tidy, sort, dedupe and replace text locally, with one-step undo.',
  },
  {
    id: 'text-statistics',
    name: 'Text statistics',
    category: 'Text & data',
    group: 'Inspect',
    accent: 'textdata',
    short: 'Word counts and readability scores.',
    blurb: 'Count words, sentences and syllables, estimate reading time and compute Flesch readability locally.',
  },
  {
    id: 'zip-files',
    name: 'ZIP files',
    category: 'Everyday',
    group: 'Organise',
    accent: 'everyday',
    short: 'Pack files, or open a zip.',
    blurb: 'Make a .zip from the files you choose, or open an archive and save its contents, with bomb and path-traversal protection.',
  },
  {
    id: 'text-encode',
    name: 'Base64 / URL encoder',
    category: 'Text & data',
    group: 'Convert',
    accent: 'textdata',
    short: 'Base64, URL and HTML, both ways.',
    blurb: 'Convert text to and from Base64, percent-encode URLs and values, and escape HTML — offline, as you type.',
  },
  {
    id: 'yaml-json',
    name: 'YAML ↔ JSON',
    category: 'Text & data',
    group: 'Convert',
    accent: 'textdata',
    short: 'Config files between the two formats.',
    blurb: 'Convert YAML to JSON or JSON to YAML locally, with the failing line and column named when the input is broken.',
  },
  {
    id: 'markdown-html',
    name: 'Markdown to HTML',
    category: 'Text & data',
    group: 'Convert',
    accent: 'textdata',
    short: 'Markdown into one clean .html file.',
    blurb: 'Render Markdown with a sandboxed live preview and download a self-contained HTML page with scripts stripped out.',
  },
  {
    id: 'regex-tester',
    name: 'Regex tester',
    category: 'Text & data',
    group: 'Inspect',
    accent: 'textdata',
    short: 'Matches, groups and replacements.',
    blurb: 'Test a regular expression against your own text, see every match with its line and groups, and preview the replacement.',
  },
  {
    id: 'hash-generator',
    name: 'Checksum generator',
    category: 'Text & data',
    group: 'Inspect',
    accent: 'textdata',
    short: 'SHA-1, SHA-256, SHA-384, SHA-512.',
    blurb: 'Compute the four common SHA digests for pasted text or a local file, and compare a download before you trust it.',
  },
  {
    id: 'uuid-generator',
    name: 'UUID generator',
    category: 'Text & data',
    group: 'Create',
    accent: 'textdata',
    short: 'Random v4 identifiers, in bulk.',
    blurb: 'Generate up to 500 version 4 UUIDs from the browser cryptographic generator, with or without hyphens.',
  },
  {
    id: 'text-diff',
    name: 'Text diff',
    category: 'Text & data',
    group: 'Inspect',
    accent: 'textdata',
    short: 'Compare two drafts line by line.',
    blurb: 'See added and removed lines between two text versions and download a .diff file, locally.',
  },
  {
    id: 'image-to-text',
    name: 'Image to text',
    category: 'Text & data',
    group: 'Convert',
    accent: 'textdata',
    short: 'Read text from an image.',
    blurb: 'Turn a screenshot, receipt or photo into editable text with a self-hosted English OCR model.',
  },
];
