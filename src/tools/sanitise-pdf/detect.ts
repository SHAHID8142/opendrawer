// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads the hazards a PDF carries so sanitise can report exactly what it removed.

import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';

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

function asDict(value: unknown): PDFDict | undefined {
  if (value instanceof PDFDict) return value;
  if (value instanceof PDFRawStream) return value.dict;
  return undefined;
}

function actionType(annot: PDFDict): string | null {
  const action = asDict(annot.lookup(PDFName.of('A')));
  const type = action?.get(PDFName.of('S'))?.toString();
  return type ?? null;
}

function countPageActions(pdf: PDFDocument, facts: SanitiseFacts): void {
  for (const page of pdf.getPages()) {
    const annots = page.node.Annots();
    if (!(annots instanceof PDFArray)) continue;
    for (let index = 0; index < annots.size(); index += 1) {
      const annot = asDict(annots.lookup(index));
      if (!annot) continue;
      const type = actionType(annot);
      if (type === '/Launch' || type === '/ImportData') facts.launchActions += 1;
      if (annot.get(PDFName.of('Subtype'))?.toString() === '/Link' && type === '/URI') {
        facts.externalLinks += 1;
      }
    }
  }
}

/** Fills the structural facts from a loaded document, pages included. */
export function collectFacts(pdf: PDFDocument): SanitiseFacts {
  const facts = emptyFacts();
  const catalog = pdf.catalog;
  const names = asDict(catalog.lookup(PDFName.of('Names')));
  if (names?.has(PDFName.of('JavaScript'))) facts.javascript = true;

  const openAction = catalog.lookup(PDFName.of('OpenAction'));
  if (openAction !== undefined && openAction !== null) {
    facts.openAction = true;
    if (asDict(openAction)?.get(PDFName.of('S'))?.toString() === '/JavaScript') facts.javascript = true;
  }

  const embedded = asDict(names?.lookup(PDFName.of('EmbeddedFiles')));
  const entries = embedded?.lookup(PDFName.of('Names'));
  if (entries instanceof PDFArray) facts.embeddedFiles = Math.floor(entries.size() / 2);

  const acroForm = asDict(catalog.lookup(PDFName.of('AcroForm')));
  if (acroForm?.has(PDFName.of('XFA'))) facts.xfa = true;

  countPageActions(pdf, facts);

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
