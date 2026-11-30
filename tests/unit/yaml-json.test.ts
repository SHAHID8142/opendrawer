// SPDX-License-Identifier: AGPL-3.0-or-later
// YAML is famously easy to get subtly wrong, so both directions and the failure messages are
// tested, including the line number a broken config reports.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { jsonToYaml, yamlToJson, MAX_CHARS } from '../../src/tools/yaml-json/convert.ts';

const yaml = `service: api
replicas: 3
enabled: true
hosts:
  - a.example.org
  - b.example.org
limits:
  cpu: "500m"
  memory: 512
`;

test('YAML becomes JSON with the right types', () => {
  const result = yamlToJson(yaml);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const parsed = JSON.parse(result.text);
  assert.equal(parsed.service, 'api');
  assert.equal(parsed.replicas, 3);
  assert.equal(parsed.enabled, true);
  assert.deepEqual(parsed.hosts, ['a.example.org', 'b.example.org']);
  assert.equal(parsed.limits.cpu, '500m');
  assert.equal(parsed.limits.memory, 512);
  assert.equal(result.keys, 7);
});

test('JSON becomes YAML that parses back to the same object', () => {
  const source = { name: 'app', ports: [80, 443], nested: { flag: false, note: null } };
  const result = jsonToYaml(JSON.stringify(source));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(result.text, /name: app/);
  const back = yamlToJson(result.text);
  assert.equal(back.ok, true);
  if (!back.ok) return;
  assert.deepEqual(JSON.parse(back.text), source);
});

test('a YAML syntax error names the line', () => {
  const broken = 'a: 1\nb: [1, 2\nc: 3\n';
  const result = yamlToJson(broken);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /line \d+/);
});

test('JSON errors keep the parser detail', () => {
  const result = jsonToYaml('{"a": 1,}');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.message, /not valid JSON/);
});

test('empty input and oversized input are refused', () => {
  assert.equal(yamlToJson('   ').ok, false);
  assert.equal(jsonToYaml('').ok, false);
  assert.equal(yamlToJson('a: ' + 'x'.repeat(MAX_CHARS + 1)).ok, false);
});

test('an empty YAML document converts to null rather than failing', () => {
  const result = yamlToJson('# only a comment\n');
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.text, 'null');
});

test('indentation is honoured in both directions', () => {
  const yaml4 = jsonToYaml('{"a":{"b":1}}', 4);
  assert.equal(yaml4.ok, true);
  if (yaml4.ok) assert.match(yaml4.text, /\n {4}b: 1/);
  const json4 = yamlToJson('a:\n    b: 1\n', 4);
  assert.equal(json4.ok, true);
  if (json4.ok) assert.match(json4.text, /\n {8}"b"/);
});
