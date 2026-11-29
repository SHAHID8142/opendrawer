// SPDX-License-Identifier: AGPL-3.0-or-later
// Office: Word, Excel and PowerPoint files. One pair of tools per format, both directions,
// because "get my content into an office file" and "get it back out" are the same job.

import type { ToolEntry } from './tools';

export const officeTools: ToolEntry[] = [
  {
    id: 'csv-to-xlsx',
    name: 'CSV to Excel',
    category: 'Office',
    group: 'Convert',
    accent: 'office',
    short: 'CSV or TSV into a real .xlsx.',
    blurb: 'Turn a CSV or tab-separated table into a workbook Excel, Sheets and Numbers open without a warning.',
    status: 'live',
  },
  {
    id: 'xlsx-to-csv',
    name: 'Excel to CSV',
    category: 'Office',
    group: 'Convert',
    accent: 'office',
    short: 'Every sheet out as CSV.',
    blurb: 'Read an .xlsx workbook and get each worksheet back as CSV, zipped together when there is more than one.',
    status: 'live',
  },
  {
    id: 'text-to-docx',
    name: 'Text to Word',
    category: 'Office',
    group: 'Create',
    accent: 'office',
    short: 'Plain text or Markdown into .docx.',
    blurb: 'Write a real Word document from text, with headings and bullet lines, ready to edit in Word or Docs.',
    status: 'live',
  },
  {
    id: 'docx-to-text',
    name: 'Word to text',
    category: 'Office',
    group: 'Convert',
    accent: 'office',
    short: 'Pull the words out of a .docx.',
    blurb: 'Extract the text and headings from a Word document as Markdown or plain text, in reading order.',
    status: 'live',
  },
  {
    id: 'text-to-pptx',
    name: 'Text to slides',
    category: 'Office',
    group: 'Create',
    accent: 'office',
    short: 'An outline into a .pptx deck.',
    blurb: 'Turn a heading-per-slide outline into a PowerPoint presentation with titled slides and bullet points.',
    status: 'live',
  },
  {
    id: 'pptx-to-text',
    name: 'Slides to text',
    category: 'Office',
    group: 'Convert',
    accent: 'office',
    short: 'Read every slide as text.',
    blurb: 'Get the text of each slide in presentation order, as Markdown or plain text, without opening PowerPoint.',
    status: 'live',
  },
];
