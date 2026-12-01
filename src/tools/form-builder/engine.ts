// SPDX-License-Identifier: AGPL-3.0-or-later
// Builds a brand-new PDF with a fillable AcroForm: text fields, checkboxes and dropdowns,
// stacked down the first page. Calculations and XFA are out of scope, and the UI says so.


export interface FormFieldSpec {
  /** The label and internal field name: Latin letters, digits, spaces, dashes. */
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown';
  /** Choices for a dropdown, comma-separated in the UI. */
  choices: string[];
}

export interface FormBuilderFileInput {
  name: string;
}

export interface FormBuilderOptions {
  fields: FormFieldSpec[];
  size: 'a4' | 'letter';
}

export type FormBuilderErrorCode =
  | 'EMPTY'
  | 'TOO_MANY_FIELDS'
  | 'INVALID_NAME'
  | 'INVALID_CHOICES'
  | 'DUPLICATE_NAME'
  | 'FAILED';

export type FormBuilderResult =
  | { ok: true; bytes: Uint8Array; fields: number; pages: number }
  | { ok: false; code: FormBuilderErrorCode; message: string };

export const MAX_FORM_FIELDS = 20;
export const MAX_NAME_LENGTH = 40;
export const FIELD_HEIGHT = 24;
export const FIELD_GAP = 44;
export const MARGIN = 56;

function failure(code: FormBuilderErrorCode, message: string): FormBuilderResult {
  return { ok: false, code, message };
}

/** Names become widget identifiers; keep them plain and unique. */
export function nameError(name: string): string | null {
  if (name.trim().length === 0) return 'Every field needs a name.';
  if (name.length > MAX_NAME_LENGTH) return `Keep names under ${MAX_NAME_LENGTH} characters.`;
  const offenders: string[] = [];
  for (const char of name) {
    const code = char.codePointAt(0) ?? 0;
    const allowed =
      (code >= 0x30 && code <= 0x39) || (code >= 0x41 && code <= 0x5a) ||
      (code >= 0x61 && code <= 0x7a) || char === ' ' || char === '-' || char === '_';
    if (!allowed && !offenders.includes(char) && offenders.length < 3) offenders.push(char);
  }
  if (offenders.length > 0) {
    return `Field names allow letters, digits, spaces, dashes and underscores only; remove: ${offenders.join(' ')}`;
  }
  return null;
}

export async function buildFormPdf(
  _input: FormBuilderFileInput,
  options: FormBuilderOptions,
): Promise<FormBuilderResult> {
  // Loaded on use: pdf-lib is half a megabyte, and no page needs it before a file is chosen.
  const { grayscale, PDFDocument, StandardFonts } = await import('pdf-lib');
  if (options.fields.length === 0) {
    return failure('EMPTY', 'Add at least one field to the form.');
  }
  if (options.fields.length > MAX_FORM_FIELDS) {
    return failure('TOO_MANY_FIELDS', `A one-page form fits ${MAX_FORM_FIELDS} fields; split the form.`);
  }
  const seen = new Set<string>();
  for (const field of options.fields) {
    const name = field.name.trim();
    const error = nameError(name);
    if (error !== null) return failure('INVALID_NAME', `"${field.name}": ${error}`);
    if (seen.has(name)) {
      return failure('DUPLICATE_NAME', `Two fields are both called "${name}". Names must be unique.`);
    }
    seen.add(name);
    if (field.kind === 'dropdown') {
      const choices = field.choices.filter((choice) => choice.trim() !== '');
      if (choices.length < 2) {
        return failure('INVALID_CHOICES', `"${name}" is a dropdown and needs at least two choices.`);
      }
    }
  }

  try {
    const size: [number, number] = options.size === 'letter' ? [612, 792] : [595.28, 841.89];
    const pdf = await PDFDocument.create();
    const pages = Math.max(1, Math.ceil(options.fields.length / 10));
    for (let index = 0; index < pages; index += 1) pdf.addPage(size);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const form = pdf.getForm();

    options.fields.forEach((field, index) => {
      const page = pdf.getPage(Math.floor(index / 10));
      const row = index % 10;
      const y = size[1] - MARGIN - FIELD_GAP * (row + 1);
      const name = field.name.trim();
      page.drawText(name, {
        x: MARGIN,
        y: y + FIELD_HEIGHT,
        size: 10,
        font,
        color: grayscale(0),
      });
      if (field.kind === 'text') {
        const box = form.createTextField(name);
        box.addToPage(page, { x: MARGIN, y, width: size[0] - MARGIN * 2, height: FIELD_HEIGHT });
      } else if (field.kind === 'checkbox') {
        const box = form.createCheckBox(name);
        box.addToPage(page, { x: MARGIN, y, width: FIELD_HEIGHT, height: FIELD_HEIGHT });
      } else {
        const box = form.createDropdown(name);
        box.addOptions(field.choices.map((choice) => choice.trim()).filter((choice) => choice !== ''));
        box.addToPage(page, { x: MARGIN, y, width: size[0] - MARGIN * 2, height: FIELD_HEIGHT });
      }
    });

    return { ok: true, bytes: await pdf.save(), fields: options.fields.length, pages };
  } catch {
    return failure('FAILED', 'The form could not be written. Try fewer fields or shorter names.');
  }
}

