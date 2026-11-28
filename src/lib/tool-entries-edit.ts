// SPDX-License-Identifier: AGPL-3.0-or-later
// Edit and Convert tools. Split from the core catalogue to keep files small.

import type { ToolEntry } from './tools';

export const editTools: ToolEntry[] = [
  {
    id: 'pdf-to-image',
    name: 'PDF to image',
    category: 'Documents',
    group: 'Convert',
    accent: 'convert',
    short: 'Export pages to PNG or JPEG.',
    blurb:
      'Turn pages into PNG or JPEG images at 72, 150 or 300 DPI, one page or a whole ZIP of them.',
    status: 'live',
  },
  {
    id: 'page-numbers',
    name: 'Page numbers',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Add numbered headers or footers.',
    blurb:
      'Stamp page numbers at the top or bottom, as a plain number or "Page 1 of 10", with an optional cover page.',
    status: 'live',
  },
  {
    id: 'watermark-pdf',
    name: 'Watermark PDF',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Stamp text across every page.',
    blurb:
      'Stamp draft or confidential text across every page, with a chosen angle, opacity and size.',
    status: 'live',
  },
  {
    id: 'flatten-pdf',
    name: 'Flatten PDF',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Lock filled forms.',
    blurb:
      'Turn form fields into fixed page content so a filled form can no longer be edited or refilled.',
    status: 'live',
  },
  {
    id: 'extract-text',
    name: 'Extract text',
    category: 'Documents',
    group: 'Convert',
    accent: 'convert',
    short: 'Copy words out as .txt.',
    blurb:
      'Read selectable PDF text and download it as plain UTF-8 text, with optional page labels.',
    status: 'live',
  },
  {
    id: 'add-image',
    name: 'Add an image',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Stamp a logo or picture.',
    blurb:
      'Place a PNG or JPEG in a corner or the centre of chosen pages, with a set width, margin and opacity.',
    status: 'live',
  },
  {
    id: 'add-text',
    name: 'Add text',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Stamp a line of text.',
    blurb:
      'Write a line of text in a corner or the centre of chosen pages, with a set size and margin.',
    status: 'live',
  },
  {
    id: 'date-stamp',
    name: 'Date stamp',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Print a date on pages.',
    blurb:
      'Stamp a calendar date onto chosen pages in three styles, in the corner and size you choose.',
    status: 'live',
  },
  {
    id: 'stamp-pdf',
    name: 'Stamp a word',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'DRAFT, PAID, RECEIVED.',
    blurb:
      'Stamp a preset word or your own short word onto chosen pages, at a size and position you control.',
    status: 'live',
  },
  {
    id: 'insert-blank',
    name: 'Insert blank pages',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Add empty pages anywhere.',
    blurb:
      'Insert one or more blank pages after any page — each blank matches the size of the page it sits next to.',
    status: 'live',
  },
  {
    id: 'ocr-pdf',
    name: 'OCR PDF',
    category: 'Documents',
    group: 'Convert',
    accent: 'convert',
    short: 'Read scans as text.',
    blurb:
      'Read scanned pages with a self-hosted OCR engine and download the recognised text as a .txt file.',
    status: 'live',
  },
  {
    id: 'repair-pdf',
    name: 'Repair PDF',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Rebuild a damaged PDF.',
    blurb:
      'Rebuild the structure of a damaged PDF and recover what qpdf can read.',
    status: 'live',
  },
  {
    id: 'fill-forms',
    name: 'Fill forms',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Complete form fields.',
    blurb:
      'Fill AcroForm text fields, checkboxes and option lists, then flatten them so they cannot be changed.',
    status: 'live',
  },
  {
    id: 'extract-images',
    name: 'Extract images',
    category: 'Documents',
    group: 'Convert',
    accent: 'convert',
    short: 'Pull pictures out of a PDF.',
    blurb:
      'Pull the raster pictures out of every page as PNG files, with a size filter and a ZIP download.',
    status: 'live',
  },
  {
    id: 'edit-metadata',
    name: 'Edit details',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Change title and author.',
    blurb:
      'Read and rewrite the title, author, subject and keywords viewers show in Document properties.',
    status: 'live',
  },
  {
    id: 'redact-pdf',
    name: 'Redact PDF',
    category: 'Documents',
    group: 'Edit',
    accent: 'delete',
    short: 'Remove content, not cover it.',
    blurb:
      'Draw boxes over sensitive areas and rasterise those pages so the text underneath is destroyed.',
    status: 'live',
  },
  {
    id: 'booklet-pdf',
    name: 'Booklet PDF',
    category: 'Documents',
    group: 'Organise',
    accent: 'convert',
    short: 'Fold-ready page spreads.',
    blurb:
      'Reorder pages into A4 landscape spreads for double-sided printing and folding.',
    status: 'live',
  },
  {
    id: 'attachments',
    name: 'Attachments',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Embed files or pull them out.',
    blurb:
      'Embed files so they travel inside a PDF, or extract the files an existing PDF carries.',
    status: 'live',
  },
  {
    id: 'bates-numbering',
    name: 'Bates numbering',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Sequential page labels.',
    blurb:
      'Number every page sequentially — your prefix, padded number and suffix — in the corner and size you choose.',
    status: 'live',
  },
  {
    id: 'sign-pdf',
    name: 'Sign PDF',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Place a visible signature.',
    blurb:
      'Place your signature image or a typed name on chosen pages — a visible mark, clearly not a certified signature.',
    status: 'live',
  },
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
];