// SPDX-License-Identifier: AGPL-3.0-or-later
// Optimise and secure tools. Split from the editing catalogue to keep files small.

import type { ToolEntry } from './tools';

export const secureTools: ToolEntry[] = [
  {
    id: 'compress-pdf',
    name: 'Compress PDF',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Squeeze a PDF without losing quality.',
    blurb:
      'Shrink a PDF losslessly by rebuilding its streams; images are not resampled.',
    status: 'live',
  },
  {
    id: 'compress-to-size',
    name: 'Compress to a size',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Hit a target like 200 KB.',
    blurb:
      'Shrink a PDF until it fits the size you need, starting lossless and rasterising pages only when it must.',
    status: 'live',
  },
  {
    id: 'protect-pdf',
    name: 'Protect PDF',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Encrypt with a password.',
    blurb:
      'Encrypt a PDF with an AES-256 password that never leaves the tab.',
    status: 'live',
  },
  {
    id: 'unlock-pdf',
    name: 'Unlock PDF',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Remove a known password.',
    blurb:
      'Remove a password you already know, with no cracking or guessing.',
    status: 'live',
  },
  {
    id: 'sanitise-pdf',
    name: 'Sanitise PDF',
    category: 'Documents',
    group: 'Edit',
    accent: 'convert',
    short: 'Strip scripts, attachments, XFA.',
    blurb:
      'Rebuild a PDF without JavaScript, open actions, embedded files, XFA, launch annotations and metadata, and see exactly what was removed.',
    status: 'live',
  },
];
