// SPDX-License-Identifier: AGPL-3.0-or-later
// Codes: QR and 1D barcodes. They share the same encoders' home because they answer the
// same question — put a scanned value on paper or on a screen.

import type { ToolEntry } from './tools';

export const codeTools: ToolEntry[] = [
  {
    id: 'qr-code',
    name: 'QR code generator',
    category: 'Codes',
    group: 'Create',
    accent: 'codes',
    short: 'Links, Wi-Fi, contacts, styled.',
    blurb:
      'Turn a link, Wi-Fi network, contact card, event or plain text into a styled QR code and download it as PNG or SVG.',
    status: 'live',
  },
  {
    id: 'barcode-generator',
    name: 'Barcode generator',
    category: 'Codes',
    group: 'Create',
    accent: 'codes',
    short: 'Code 128, EAN, UPC, ITF, Codabar.',
    blurb:
      'Make retail and logistics barcodes — Code 128, Code 39, EAN-13, EAN-8, UPC-A, ITF-14 and Codabar — as PNG or SVG.',
    status: 'live',
  },
];
