// SPDX-License-Identifier: AGPL-3.0-or-later
// Convert tools added in the wave-3 push. Split from the editing catalogue.

import type { ToolEntry } from './tools';

export const convertTools: ToolEntry[] = [
  {
    id: 'compare-pdf',
    name: 'Compare PDF',
    category: 'Documents',
    group: 'Inspect',
    accent: 'inspect',
    short: 'Two versions, line diff.',
    blurb:
      'Read the text of two PDF versions and see exactly which lines were added or removed. Text only.',
    status: 'live',
  },
  {
    id: 'whiteout',
    name: 'Whiteout',
    category: 'Documents',
    group: 'Edit',
    accent: 'delete',
    short: 'Paint over, not remove.',
    blurb:
      'Paint white boxes over parts of a page for clean prints. Cosmetic only — the content underneath stays in the file; Redact removes it.',
    status: 'live',
  },
  {
    id: 'annotate',
    name: 'Annotate',
    category: 'Documents',
    group: 'Edit',
    accent: 'delete',
    short: 'Highlight, underline, strike.',
    blurb:
      'Draw highlight, underline and strikethrough marks onto chosen pages by dragging boxes.',
    status: 'live',
  },
  {
    id: 'edit-text',
    name: 'Edit text',
    category: 'Documents',
    group: 'Edit',
    accent: 'delete',
    short: 'Click a line and retype it.',
    blurb:
      'Replace a line of text in place — same position, matching size, approximate font. No reflow; scans need OCR first.',
    status: 'live',
  },
  {
    id: 'pdf-to-longimage',
    name: 'PDF to long image',
    category: 'Documents',
    group: 'Convert',
    accent: 'convert',
    short: 'All pages, one tall image.',
    blurb:
      'Stack every page of a PDF into one tall PNG or JPEG at the width you choose, ready for scrolling.',
    status: 'live',
  },
  {
    id: 'html-to-pdf',
    name: 'HTML to PDF',
    category: 'Documents',
    group: 'Create',
    accent: 'convert',
    short: 'Print a local HTML file.',
    blurb:
      'Preview a local HTML file with scripts stripped, then save it as a PDF through your browser’s print dialog.',
    status: 'live',
  },
  {
    id: 'create-pdf',
    name: 'Create PDF',
    category: 'Documents',
    group: 'Create',
    accent: 'create',
    short: 'New blank or titled pages.',
    blurb:
      'Generate a fresh PDF with the page count, A4 or Letter size and optional title you choose.',
    status: 'live',
  },
  {
    id: 'pdf-to-markdown',
    name: 'PDF to Markdown',
    category: 'Documents',
    group: 'Convert',
    accent: 'convert',
    short: 'Guessed headings and bullets.',
    blurb:
      'Convert the text layer of a PDF into Markdown — headings guessed from font sizes, bullets from leading marks.',
    status: 'live',
  },
  {
    id: 'pdf-to-word',
    name: 'PDF to Word',
    category: 'Documents',
    group: 'Convert',
    accent: 'convert',
    short: 'Text layer into a .docx.',
    blurb:
      'Rebuild a text PDF as an editable Word document: body text survives, headings are guessed, layout and tables do not.',
    status: 'live',
  },
  {
    id: 'scan-to-pdf',
    name: 'Scan to PDF',
    category: 'Documents',
    group: 'Create',
    accent: 'create',
    short: 'Photos of pages, cleaned.',
    blurb:
      'Turn photos of pages into one PDF with grayscale, contrast and rotation cleanup — no deskew, honestly stated.',
    status: 'live',
  },
  {
    id: 'pdf-to-html',
    name: 'PDF to HTML',
    category: 'Documents',
    group: 'Convert',
    accent: 'convert',
    short: 'Flowing text, escaped.',
    blurb:
      'Convert the text layer of a PDF into a standalone HTML page with guessed headings and bullets.',
    status: 'live',
  },
  {
    id: 'form-builder',
    name: 'Form builder',
    category: 'Documents',
    group: 'Create',
    accent: 'create',
    short: 'Text, checkbox, dropdown fields.',
    blurb:
      'Build a standard fillable AcroForm with named text lines, checkboxes and dropdowns on A4 or Letter.',
    status: 'live',
  },
];
