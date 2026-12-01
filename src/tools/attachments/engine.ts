// SPDX-License-Identifier: AGPL-3.0-or-later
// Embeds files inside a PDF and extracts embedded files back out. Attachment bytes always
// travel as Uint8Array: pdf-lib's string input path mangles non-ASCII bytes (verified).

import type { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFString } from 'pdf-lib';
import { looksLikePdf } from '../../lib/pdf.ts';

export interface PdfFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface AttachmentFile {
  name: string;
  bytes: Uint8Array;
}

export interface ExtractedFile {
  name: string;
  bytes: Uint8Array;
}

export type AttachErrorCode =
  | 'NOT_PDF'
  | 'ENCRYPTED'
  | 'CORRUPT'
  | 'EMPTY'
  | 'TOO_MANY'
  | 'FILE_TOO_LARGE'
  | 'FAILED';

export type AttachResult =
  | { ok: true; bytes: Uint8Array; attached: number }
  | { ok: false; code: AttachErrorCode; message: string };

export type ExtractErrorCode = 'NOT_PDF' | 'ENCRYPTED' | 'CORRUPT' | 'FAILED';

export type ExtractResult =
  | { ok: true; files: ExtractedFile[] }
  | { ok: false; code: ExtractErrorCode; message: string };

export const MAX_ATTACHMENTS = 10;
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const MAX_EXTRACTED_FILES = 50;

function loadFailure(cause: unknown, name: string, verb: string): { code: 'ENCRYPTED' | 'CORRUPT'; message: string } {
  const message = cause instanceof Error ? cause.message : '';
  if (/encrypt|password/i.test(message)) {
    return {
      code: 'ENCRYPTED',
      message: `"${name}" is password protected. Remove the password first, then ${verb}.`,
    };
  }
  return {
    code: 'CORRUPT',
    message: `"${name}" could not be read. The file may be damaged or incomplete.`,
  };
}

/** Attachment names must be plain file names; separators would fake a folder tree. */
export function safeAttachmentName(name: string, used: Set<string>): string {
  const cleaned = name.replace(/[/\\]+/g, '_').trim();
  const base = cleaned === '' ? 'file' : cleaned;
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const extension = dot > 0 ? base.slice(dot) : '';
  let index = 2;
  let candidate = `${stem}-${index}${extension}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${stem}-${index}${extension}`;
  }
  used.add(candidate);
  return candidate;
}

export async function attachFilesToPdf(
  input: PdfFileInput,
  files: AttachmentFile[],
): Promise<AttachResult> {
  if (!looksLikePdf(input.bytes)) {
    return { ok: false, code: 'NOT_PDF', message: `"${input.name}" is not a PDF file.` };
  }
  if (files.length === 0) {
    return { ok: false, code: 'EMPTY', message: 'Choose at least one file to embed.' };
  }
  if (files.length > MAX_ATTACHMENTS) {
    return {
      ok: false,
      code: 'TOO_MANY',
      message: `This tool embeds up to ${MAX_ATTACHMENTS} files at once.`,
    };
  }
  for (const file of files) {
    if (file.bytes.length > MAX_ATTACHMENT_BYTES) {
      return {
        ok: false,
        code: 'FILE_TOO_LARGE',
        message: `"${file.name}" is ${(file.bytes.length / (1024 * 1024)).toFixed(1)} MB. The limit per file is 25 MB.`,
      };
    }
  }

  // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file arrives.
  const { PDFDocument } = await import('pdf-lib');

  let pdf;
  try {
    pdf = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const failure = loadFailure(cause, input.name, 'embed files');
    return { ok: false, code: failure.code, message: failure.message };
  }

  try {
    const used = new Set<string>();
    for (const file of files) {
      const name = safeAttachmentName(file.name, used);
      await pdf.attach(file.bytes, name, { mimeType: 'application/octet-stream' });
    }
    return { ok: true, bytes: await pdf.save(), attached: files.length };
  } catch {
    return {
      ok: false,
      code: 'FAILED',
      message: 'The files could not be embedded. Try fewer or smaller files.',
    };
  }
}

export async function extractEmbeddedFiles(input: PdfFileInput): Promise<ExtractResult> {
  if (!looksLikePdf(input.bytes)) {
    return { ok: false, code: 'NOT_PDF', message: `"${input.name}" is not a PDF file.` };
  }

  const { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFString, decodePDFRawStream } =
    await import('pdf-lib');

  let doc;
  try {
    doc = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const failure = loadFailure(cause, input.name, 'extract attachments');
    return { ok: false, code: failure.code, message: failure.message };
  }

  try {
    const names = doc.catalog.lookup(PDFName.of('Names'));
    const embedded = names instanceof PDFDict ? names.lookup(PDFName.of('EmbeddedFiles')) : undefined;
    const tree = embedded instanceof PDFDict ? embedded.lookup(PDFName.of('Names')) : undefined;
    if (!(tree instanceof PDFArray)) {
      // No PDFArray: the document simply has no attachment name tree.
      return { ok: true, files: [] };
    }
    const files: ExtractedFile[] = [];
    const used = new Set<string>();
    for (let index = 0; index < tree.size() && files.length < MAX_EXTRACTED_FILES; index += 2) {
      const label = tree.lookup(index);
      const spec = tree.lookup(index + 1);
      if (!(spec instanceof PDFDict)) continue;
      const ef = spec.lookup(PDFName.of('EF'));
      const stream = ef instanceof PDFDict ? ef.lookup(PDFName.of('F')) : undefined;
      if (!(stream instanceof PDFRawStream)) continue;
      const raw =
        label instanceof PDFString || label instanceof PDFHexString
          ? label.decodeText()
          : `attachment-${files.length + 1}`;
      files.push({
        name: safeAttachmentName(raw, used),
        bytes: decodePDFRawStream(stream).decode(),
      });
    }
    return { ok: true, files };
  } catch {
    return {
      ok: false,
      code: 'FAILED',
      message: 'The embedded files could not be read from this PDF.',
    };
  }
}
