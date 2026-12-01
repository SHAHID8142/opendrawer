// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads the hazards a PDF carries so sanitise can report exactly what it removed.

import type { PDFArray, PDFDict, PDFDocument, PDFRawStream } from 'pdf-lib';

/** The library itself, so the readers can do `instanceof` and PDFName lookups without a static import. */
type PdfLib = typeof import('pdf-lib');

export interface SanitiseFacts {
  /** JavaScript in the document: Names/JavaScript tree or an OpenAction of type /JavaScript. */
  javascript: boolean;
  /** Any OpenAction at all — auto-run behaviour of any kind. */
  openAction: boolean;
  /** Files embedded inside the PDF. */
  embeddedFiles: number;
  /** The legacy XFA form system. */
  xfa: boolean;
  /** Page annotations whose action launches or imports another file. */
  launchActions: number;
  /** Page link annotations that open an external URI. */
  externalLinks: number;
  /** How many standard document-info fields carry a value. */
  metadataFields: number;
}

export function emptyFacts(): SanitiseFacts {
  return {
    javascript: false,
    openAction: false,
    embeddedFiles: 0,
    xfa: false,
    launchActions: 0,
    externalLinks: 0,
    metadataFields: 0,
  };
}

function asDict(value: unknown, lib: PdfLib): PDFDict | undefined {
  if (value instanceof lib.PDFDict) return value;
  if (value instanceof lib.PDFRawStream) return value.dict;
  return undefined;
}

function actionType(annot: PDFDict, lib: PdfLib): string | null {
  const action = asDict(annot.lookup(lib.PDFName.of('A')), lib);
  const type = action?.get(lib.PDFName.of('S'))?.toString();
  return type ?? null;
}

function countPageActions(pdf: PDFDocument, facts: SanitiseFacts, lib: PdfLib): void {
  for (const page of pdf.getPages()) {
    const annots = page.node.Annots();
    if (!(annots instanceof lib.PDFArray)) continue;
    for (let index = 0; index < annots.size(); index += 1) {
      const annot = asDict(annots.lookup(index), lib);
      if (!annot) continue;
      const type = actionType(annot, lib);
      if (type === '/Launch' || type === '/ImportData') facts.launchActions += 1;
      if (annot.get(lib.PDFName.of('Subtype'))?.toString() === '/Link' && type === '/URI') {
        facts.externalLinks += 1;
      }
    }
  }
}

/** Fills the structural facts from a loaded document, pages included. */
export function collectFacts(pdf: PDFDocument, lib: PdfLib): SanitiseFacts {
  const facts = emptyFacts();
  const catalog = pdf.catalog;
  const names = asDict(catalog.lookup(lib.PDFName.of('Names')), lib);
  if (names?.has(lib.PDFName.of('JavaScript'))) facts.javascript = true;

  const openAction = catalog.lookup(lib.PDFName.of('OpenAction'));
  if (openAction !== undefined && openAction !== null) {
    facts.openAction = true;
    if (asDict(openAction, lib)?.get(lib.PDFName.of('S'))?.toString() === '/JavaScript') facts.javascript = true;
  }

  const embedded = asDict(names?.lookup(lib.PDFName.of('EmbeddedFiles')), lib);
  const entries = embedded?.lookup(lib.PDFName.of('Names'));
  if (entries instanceof lib.PDFArray) facts.embeddedFiles = Math.floor(entries.size() / 2);

  const acroForm = asDict(catalog.lookup(lib.PDFName.of('AcroForm')), lib);
  if (acroForm?.has(lib.PDFName.of('XFA'))) facts.xfa = true;

  countPageActions(pdf, facts, lib);

  for (const value of [
    pdf.getTitle(),
    pdf.getAuthor(),
    pdf.getSubject(),
    pdf.getKeywords(),
    pdf.getCreator(),
    pdf.getProducer(),
  ]) {
    if (value !== undefined && value !== '') facts.metadataFields += 1;
  }
  return facts;
}

/** Plain-language rows for the result panel, only naming what was actually found. */
export function describeRemovals(facts: SanitiseFacts): string[] {
  const removed: string[] = [];
  if (facts.javascript) removed.push('JavaScript that could run when the file is opened');
  if (facts.openAction && !facts.javascript) removed.push('the automatic open action');
  if (facts.embeddedFiles > 0) {
    removed.push(
      `${facts.embeddedFiles} embedded file${facts.embeddedFiles === 1 ? '' : 's'} travelling inside the PDF`,
    );
  }
  if (facts.xfa) removed.push('the XFA form definition');
  if (facts.launchActions > 0) {
    removed.push(
      `${facts.launchActions} annotation${facts.launchActions === 1 ? '' : 's'} that could open or import other files`,
    );
  }
  if (facts.externalLinks > 0) {
    removed.push(`${facts.externalLinks} external link${facts.externalLinks === 1 ? '' : 's'}`);
  }
  if (facts.metadataFields > 0) {
    removed.push(`${facts.metadataFields} document-info field${facts.metadataFields === 1 ? '' : 's'}`);
  }
  removed.push('bookmarks and form fields, which the rebuild does not carry over');
  return removed;
}
