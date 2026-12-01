// SPDX-License-Identifier: AGPL-3.0-or-later
// Sanitise: rebuilds the PDF into a fresh document, which drops catalog-level hazards by
// construction (JavaScript trees, OpenAction, embedded files, XFA, metadata, bookmarks,
// AcroForm), then strips dangerous page annotations one level at a time.

import type { PDFDict, PDFDocument, PDFObject } from 'pdf-lib';

/** The library itself, handed to the helpers that need its classes for `instanceof` checks. */
type PdfLib = typeof import('pdf-lib');
import { looksLikePdf } from '../../lib/pdf.ts';
import { collectFacts, describeRemovals, type SanitiseFacts } from './detect.ts';

export interface SanitiseInput {
  name: string;
  bytes: Uint8Array;
}

export interface SanitiseOptions {
  /** Also remove /Link annotations whose action opens an external URI. */
  stripExternalLinks: boolean;
}

export type SanitiseErrorCode = 'NOT_PDF' | 'ENCRYPTED' | 'CORRUPT' | 'FAILED';

export type SanitiseResult =
  | { ok: true; bytes: Uint8Array; facts: SanitiseFacts; removed: string[] }
  | { ok: false; code: SanitiseErrorCode; message: string };

function asDict(value: unknown, lib: PdfLib): PDFDict | undefined {
  if (value instanceof lib.PDFDict) return value;
  if (value instanceof lib.PDFRawStream) return value.dict;
  return undefined;
}

function isKept(annot: PDFDict, stripExternalLinks: boolean, lib: PdfLib): boolean {
  const action = asDict(annot.lookup(lib.PDFName.of('A')), lib);
  const actionType = action?.get(lib.PDFName.of('S'))?.toString() ?? null;
  if (actionType === '/Launch' || actionType === '/ImportData') return false;
  const subtype = annot.get(lib.PDFName.of('Subtype'))?.toString();
  if (subtype === '/FileAttachment') return false;
  if (stripExternalLinks && subtype === '/Link' && actionType === '/URI') return false;
  return true;
}

/** Rewrites each page's /Annots without the entries the options refuse. */
function stripPageAnnots(output: PDFDocument, stripExternalLinks: boolean, lib: PdfLib): void {
  for (const page of output.getPages()) {
    const annots = page.node.Annots();
    if (!(annots instanceof lib.PDFArray)) continue;
    const kept: PDFObject[] = [];
    for (let index = 0; index < annots.size(); index += 1) {
      const entry = annots.get(index);
      const dict = asDict(annots.lookup(index), lib);
      if (dict && !isKept(dict, stripExternalLinks, lib)) continue;
      kept.push(entry);
    }
    if (kept.length === annots.size()) continue;
    if (kept.length === 0) {
      page.node.delete(lib.PDFName.of('Annots'));
    } else {
      page.node.set(lib.PDFName.of('Annots'), output.context.obj(kept));
    }
  }
}

export async function sanitisePdf(
  input: SanitiseInput,
  options: SanitiseOptions,
): Promise<SanitiseResult> {
  if (!looksLikePdf(input.bytes)) {
    return { ok: false, code: 'NOT_PDF', message: `"${input.name}" is not a PDF file.` };
  }
  // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file arrives.
  const lib = await import('pdf-lib');
  const { PDFDocument } = lib;

  let source;
  try {
    source = await PDFDocument.load(input.bytes, { updateMetadata: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (/encrypt|password/i.test(message)) {
      return {
        ok: false,
        code: 'ENCRYPTED',
        message: `"${input.name}" is password protected. Remove the password first, then sanitise it.`,
      };
    }
    return {
      ok: false,
      code: 'CORRUPT',
      message: `"${input.name}" could not be read. The file may be damaged; try Repair first.`,
    };
  }

  const facts = collectFacts(source, lib);

  try {
    // A fresh document carries none of the source catalog: no Names/JavaScript, no
    // OpenAction, no EmbeddedFiles, no AcroForm/XFA, no Info metadata, no outlines.
    // A fresh document without the default producer/creator stamps: metadata is gone.
    const output = await PDFDocument.create({ updateMetadata: false });
    const copied = await output.copyPages(
      source,
      source.getPageIndices(),
    );
    for (const page of copied) output.addPage(page);
    stripPageAnnots(output, options.stripExternalLinks, lib);
    const bytes = await output.save();
    return { ok: true, bytes, facts, removed: describeRemovals(facts) };
  } catch {
    return {
      ok: false,
      code: 'FAILED',
      message: 'The cleaned file could not be written. Try again, possibly without the link option.',
    };
  }
}
