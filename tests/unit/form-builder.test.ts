// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves form-builder: fields land in the AcroForm with types, names validate, guards fire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import { buildFormPdf, MAX_FORM_FIELDS, nameError } from '../../src/tools/form-builder/engine.ts';

test('builds a fillable form with all three field kinds', async () => {
  const result = await buildFormPdf({ name: 'form.pdf' }, {
    fields: [
      { name: 'Email address', kind: 'text', choices: [] },
      { name: 'Subscribe', kind: 'checkbox', choices: [] },
      { name: 'Country', kind: 'dropdown', choices: ['Netherlands', 'Japan'] },
    ],
    size: 'a4',
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.fields, 3);

  const back = await PDFDocument.load(result.bytes, { updateMetadata: false });
  const names = back.getForm().getFields().map((field) => field.getName());
  assert.deepEqual(names.sort(), ['Country', 'Email address', 'Subscribe']);
});

test('rejects duplicate field names', async () => {
  const result = await buildFormPdf({ name: 'form.pdf' }, {
    fields: [
      { name: 'Email', kind: 'text', choices: [] },
      { name: 'Email', kind: 'text', choices: [] },
    ],
    size: 'a4',
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'DUPLICATE_NAME');
});

test('dropdowns need at least two choices', async () => {
  const result = await buildFormPdf({ name: 'form.pdf' }, {
    fields: [{ name: 'Country', kind: 'dropdown', choices: ['One', '', ' '] }],
    size: 'a4',
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'INVALID_CHOICES');
});

test('field names reject symbols beyond dashes and underscores', () => {
  assert.equal(nameError('Email address 2'), null);
  assert.equal(nameError('email_work'), null);
  assert.ok(nameError('E-mail <work>') !== null);
  assert.ok(nameError('') !== null);
  assert.ok(nameError('x'.repeat(MAX_FORM_FIELDS * 10)) !== null);
});

test('rejects an empty field list', async () => {
  const result = await buildFormPdf({ name: 'form.pdf' }, { fields: [], size: 'a4' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'EMPTY');
});
