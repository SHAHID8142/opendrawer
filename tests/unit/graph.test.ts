// SPDX-License-Identifier: AGPL-3.0-or-later
// Proves the weight gates count the chunk that actually dominates a tool page. Walking only
// `component-url` reported 61 KB as "the whole initial script" while the browser fetched 249 KB:
// `renderer-url` names the hydration runtime in an attribute, never in `src=`, so nothing swept it.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { componentEntry, pageScriptBytes, rendererEntry } from '../../scripts/gates/lib/graph.mjs';

/** `graph.mjs` ships without types, so the module surface is restated here for the checker. */
type Graph = {
  componentEntry: (pageDir: string, dist: string) => Promise<string | null>;
  rendererEntry: (pageDir: string, dist: string) => Promise<string | null>;
  pageScriptBytes: (pageDir: string, dist: string) => Promise<number>;
};
const graph = { componentEntry, rendererEntry, pageScriptBytes } satisfies Graph;

/** A page whose island boots `entry` and hydrates through `renderer`. */
async function page(html: string) {
  const dist = await mkdtemp(join(tmpdir(), 'graph-'));
  const dir = join(dist, 'tools', 'demo');
  await mkdir(join(dir, '_astro'), { recursive: true }).catch(() => {});
  await mkdir(join(dist, '_astro'), { recursive: true });
  await writeFile(join(dir, 'index.html'), html);
  return { dist, dir };
}

test('counts the renderer, not just the component entry', async () => {
  const { dist, dir } = await page(
    '<astro-island component-url="/_astro/Tool.js" renderer-url="/_astro/client.js"></astro-island>',
  );
  await writeFile(join(dist, '_astro', 'Tool.js'), 'x'.repeat(1000));
  await writeFile(join(dist, '_astro', 'client.js'), 'x'.repeat(50_000));

  assert.equal((await componentEntry(dir, dist))?.endsWith('/_astro/Tool.js'), true);
  assert.equal((await rendererEntry(dir, dist))?.endsWith('/_astro/client.js'), true);
  // The regression: 1000 bytes would be the answer if the renderer were skipped.
  assert.equal(await pageScriptBytes(dir, dist), 51_000);
});

test('follows the renderer’s own static imports', async () => {
  const { dist, dir } = await page('<astro-island renderer-url="/_astro/client.js"></astro-island>');
  const renderer = 'import { h } from "./react.js";';
  const react = 'x'.repeat(2000);
  await writeFile(join(dist, '_astro', 'client.js'), renderer);
  await writeFile(join(dist, '_astro', 'react.js'), react);

  assert.equal(await pageScriptBytes(dir, dist), renderer.length + react.length);
});

test('a page with no island costs nothing and does not throw', async () => {  const { dist, dir } = await page('<p>no island here</p>');

  assert.equal(await componentEntry(dir, dist), null);
  assert.equal(await rendererEntry(dir, dist), null);
  assert.equal(await pageScriptBytes(dir, dist), 0);
});

test('a declared entry that is missing from disk counts as zero', async () => {
  const { dist, dir } = await page('<astro-island component-url="/_astro/gone.js"></astro-island>');

  assert.equal(await pageScriptBytes(dir, dist), 0);
});
