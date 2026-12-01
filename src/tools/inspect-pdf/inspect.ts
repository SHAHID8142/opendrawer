// SPDX-License-Identifier: AGPL-3.0-or-later
// Pure structural PDF inspector: checks metadata, scripts, embedded files, forms, and page sizes.
import type { PDFDocument } from 'pdf-lib';
import { formatBytes } from '../../lib/format.ts';
import type { FlagSeverity, MetadataSummary, PrivacyFlag } from './pdf-features.ts';

export type { FlagSeverity, PrivacyFlag };

export interface PageSize {
  width: number;
  height: number;
  rotation: number;
}

export interface InspectResult {
  fileName: string;
  fileBytes: number;
  pdfVersion: string | null;
  linearized: boolean;
  incrementalSaves: number;
  encrypted: boolean;
  pageCount: number;
  pageSizes: PageSize[];
  mixedPageSizes: boolean;
  fonts: number;
  images: number;
  annotations: number;
  signatures: number;
  acroForm: boolean;
  xfa: boolean;
  javascript: boolean;
  attachments: number;
  metadata: MetadataSummary;
  flags: PrivacyFlag[];
  warnings: string[];
}

const MAX_BYTES = 100 * 1024 * 1024;

export async function inspectPdf(file: File): Promise<InspectResult> {
  const warnings: string[] = [];

  if (file.size > MAX_BYTES) {
    throw new Error(
      `This file is ${formatBytes(file.size)}. The inspector stops at ${formatBytes(MAX_BYTES)} so a huge file cannot freeze the tab.`,
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  // Loaded on use: neither the readers nor pdf-lib are needed to show the page.
  const features = await import('./pdf-features.ts');
  const { PDFDocument, PDFName } = await import('pdf-lib');

  const header = features.decodeHeader(bytes);
  if (header.version === null) {
    throw new Error(
      'This file does not start with a PDF header, so it is not a PDF. It may be a renamed image or a damaged download.',
    );
  }

  let doc: PDFDocument;
  let encrypted = false;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/encrypt/i.test(message)) {
      encrypted = true;
      warnings.push(
        'This file is encrypted with a password. Its page count and page sizes can be read, but its metadata, fonts and embedded files cannot.',
      );
      doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
    } else {
      throw new Error('This file could not be read as a PDF. It may be truncated or damaged.');
    }
  }

  const pageSizes: PageSize[] = [];
  let fonts = 0;
  let images = 0;
  let annotations = 0;
  let signatures = 0;

  const pages = doc.getPages();
  for (const page of pages) {
    const size = page.getSize();
    pageSizes.push({
      width: Math.round(size.width * 100) / 100,
      height: Math.round(size.height * 100) / 100,
      rotation: page.getRotation().angle,
    });
    const facts = features.pageFeatures(page);
    fonts += facts.fonts;
    images += facts.images;
    annotations += facts.annotations;
    signatures += facts.signatures;
  }

  const catalog = doc.catalog;
  const names = features.dictionary(catalog.lookup(PDFName.of('Names')));
  const acroForm = features.dictionary(catalog.lookup(PDFName.of('AcroForm')));
  const xfa = acroForm ? acroForm.has(PDFName.of('XFA')) : false;
  const javascript = features.hasJavaScript(catalog);
  const attachments = features.countEmbeddedFiles(names);
  const incrementalSaves = features.countEndOfFileMarkers(bytes);

  const metadata: MetadataSummary = {
    title: doc.getTitle(),
    author: doc.getAuthor(),
    subject: doc.getSubject(),
    creator: doc.getCreator(),
    producer: doc.getProducer(),
    created: features.isoDate(doc.getCreationDate()),
    modified: features.isoDate(doc.getModificationDate()),
  };

  const uniqueSizes = new Set(pageSizes.map((size) => `${size.width}x${size.height}`));
  const flags = features.buildPrivacyFlags(metadata, {
    incrementalSaves,
    javascript,
    attachments,
    xfa,
    signatures,
    encrypted,
  });

  return {
    fileName: file.name,
    fileBytes: file.size,
    pdfVersion: header.version,
    linearized: header.linearized,
    incrementalSaves,
    encrypted,
    pageCount: pages.length,
    pageSizes,
    mixedPageSizes: uniqueSizes.size > 1,
    fonts,
    images,
    annotations,
    signatures,
    acroForm: acroForm !== undefined,
    xfa,
    javascript,
    attachments,
    metadata,
    flags,
    warnings,
  };
}
