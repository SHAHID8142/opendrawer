// SPDX-License-Identifier: AGPL-3.0-or-later
// Percent-encoding, Base64 and HTML escaping are the three transformations people get wrong by
// hand, so each direction and each refusal is tested.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  base64Decode,
  base64Encode,
  htmlDecode,
  htmlEncode,
  percentDecode,
  percentEncode,
} from '../../src/tools/text-encode/encode.ts';

test('base64 round-trips UTF-8, including emoji and RTL text', () => {
  for (const text of ['hello', 'Grüße', '你好世界', '😀 👍', 'مرحبا', 'line one\nline two']) {
    const encoded = base64Encode(text);
    const back = base64Decode(encoded);
    assert.equal(back.ok, true, `failed for ${text}`);
    if (back.ok) assert.equal(back.text, text);
  }
});

test('the URL-safe variant drops padding and swaps the two symbols', () => {
  const encoded = base64Encode('any carnal pleasure?', 'url');
  assert.doesNotMatch(encoded, /[+/=]/);
  const back = base64Decode(encoded);
  assert.equal(back.ok, true);
  if (back.ok) assert.equal(back.text, 'any carnal pleasure?');
});

test('base64 decoding tolerates whitespace and missing padding', () => {
  const back = base64Decode(' aGVs\nbG8 ');
  assert.equal(back.ok, true);
  if (back.ok) assert.equal(back.text, 'hello');
});

test('base64 refuses what is not base64, and binary that is not text', () => {
  assert.equal(base64Decode('').ok, false);
  const bad = base64Decode('hello £ world!');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.message, /not base64/);

  // 0xFF 0xFE is not valid UTF-8.
  const binary = base64Decode('/v4=');
  assert.equal(binary.ok, false);
  if (!binary.ok) assert.match(binary.message, /binary/);
});

test('percent-encoding picks the right rule for the job', () => {
  assert.equal(percentEncode('a b&c', 'component'), 'a%20b%26c');
  // Path mode keeps what a URL may legally contain and escapes only the two characters that
  // would end the path early.
  assert.equal(percentEncode('https://example.org/a b?x=1&y=2', 'path'), 'https://example.org/a%20b%3Fx=1&y=2');
  assert.equal(percentEncode('a b&c', 'query'), 'a+b%26c');
  assert.equal(percentEncode('a b&c', 'all'), 'a%20b%26c');
});

test('percent-decoding restores the text and refuses broken input', () => {
  const back = percentDecode('a%20b%26c+d');
  assert.equal(back.ok, true);
  if (back.ok) assert.equal(back.text, 'a b&c d');

  assert.equal(percentDecode('plain text').ok, false);
  const broken = percentDecode('100%');
  assert.equal(broken.ok, false);
  if (!broken.ok) assert.match(broken.message, /two hex digits|percent-encoded/);
});

test('HTML escaping covers exactly the five reserved characters', () => {
  assert.equal(htmlEncode(`<a href="x">it's & more</a>`), '&lt;a href=&quot;x&quot;&gt;it&#39;s &amp; more&lt;/a&gt;');
  assert.equal(htmlDecode('&lt;b&gt;&amp;&quot;&#39;&lt;/b&gt;'), `<b>&"'</b>`);
  assert.equal(htmlDecode(htmlEncode('plain')) , 'plain');
});
