// SPDX-License-Identifier: AGPL-3.0-or-later
// A ZIP tool is only trustworthy if it refuses the things archives are used for: traversal names,
// bombs, corrupt entries. Each of those is a test, plus the round trip through a real unzip.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { writeZip } from '../../src/lib/zip-write.ts';
import { unzip } from '../../src/lib/zip-archive.ts';
import { extractEntry, inspectZip, MAX_ENTRIES, safeName } from '../../src/tools/zip-files/archive.ts';

const text = (value: string) => new TextEncoder().encode(value);

test('a deflated archive unzips to the same bytes', async () => {
  const payload = text('The quick brown fox jumps over the lazy dog. '.repeat(40));
  const archive = await writeZip([{ name: 'notes.txt', bytes: payload }, { name: 'tiny.txt', bytes: text('hi') }]);
  const entries = await unzip(archive);
  assert.deepEqual(entries.map((entry) => entry.name).sort(), ['notes.txt', 'tiny.txt']);
  const notes = entries.find((entry) => entry.name === 'notes.txt');
  assert.equal(new TextDecoder().decode(notes?.bytes), new TextDecoder().decode(payload));
  // Deflate has to actually shrink repeated text, or the writer is not compressing.
  assert.ok(archive.length < payload.length);
});

test('stored mode keeps every byte readable', async () => {
  const archive = await writeZip([{ name: 'a.bin', bytes: new Uint8Array([0, 1, 2, 250]) }], 'store');
  const entries = await unzip(archive);
  assert.deepEqual([...(entries[0]?.bytes ?? [])], [0, 1, 2, 250]);
});

test('names are reduced to a safe file name', () => {
  assert.equal(safeName('../../etc/passwd'), 'passwd');
  assert.equal(safeName('C:\\Windows\\System32\\drivers\\etc\\hosts'), 'hosts');
  assert.equal(safeName('/absolute/path/report.pdf'), 'report.pdf');
  assert.equal(safeName('folder/sub/photo.jpg'), 'photo.jpg');
  assert.equal(safeName('bad\u0000name.txt'), 'bad_name.txt');
  assert.equal(safeName('...hidden'), 'hidden');
});

test('two entries with the same name do not overwrite each other', () => {
  const used = new Set<string>();
  assert.equal(safeName('a/report.pdf', used), 'report.pdf');
  assert.equal(safeName('b/report.pdf', used), 'report-2.pdf');
  assert.equal(safeName('c/REPORT.pdf', used), 'REPORT-3.pdf');
});

test('the directory is read without inflating anything', async () => {
  const archive = await writeZip([{ name: 'one.txt', bytes: text('one') }, { name: 'dir/two.txt', bytes: text('two') }]);
  const inspected = inspectZip(archive);
  assert.equal(inspected.ok, true);
  if (!inspected.ok) return;
  assert.deepEqual(inspected.items.map((item) => item.name), ['one.txt', 'two.txt']);
  assert.deepEqual(inspected.items.map((item) => item.rawName), ['one.txt', 'dir/two.txt']);
  assert.equal(inspected.totalBytes, 6);
});

test('a single entry extracts with its checksum verified', async () => {
  const archive = await writeZip([{ name: 'hello.txt', bytes: text('hello there') }]);
  const inspected = inspectZip(archive);
  assert.equal(inspected.ok, true);
  if (!inspected.ok) return;
  const extracted = await extractEntry(archive, inspected.items[0]!);
  assert.equal(extracted.ok, true);
  if (extracted.ok) assert.equal(new TextDecoder().decode(extracted.bytes), 'hello there');
});

test('a corrupted entry is caught by its CRC instead of being handed over', async () => {
  const archive = await writeZip([{ name: 'data.txt', bytes: text('abcdefghij') }], 'store');
  const inspected = inspectZip(archive);
  assert.equal(inspected.ok, true);
  if (!inspected.ok) return;
  // Flip a byte inside the stored payload: the archive still parses, the data no longer matches.
  const damaged = archive.slice();
  damaged[30 + 'data.txt'.length + 2] = 0x5a;
  const extracted = await extractEntry(damaged, inspected.items[0]!);
  assert.equal(extracted.ok, false);
  if (!extracted.ok) assert.match(extracted.message, /checksum/);
});

test('a file that is not a zip is refused with a reason', () => {
  const result = inspectZip(text('definitely not a zip file, just words'));
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.message, /not a ZIP/);
});

test('an archive with too many entries is refused before anything is unpacked', async () => {
  const entries = Array.from({ length: MAX_ENTRIES + 1 }, (_, index) => ({ name: `f${index}.txt`, bytes: text('x') }));
  const archive = await writeZip(entries, 'store');
  const result = inspectZip(archive);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.message, /up to 500|holds 501 entries/);
});
