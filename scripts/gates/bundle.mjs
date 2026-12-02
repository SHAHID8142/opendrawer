#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// UI-G12 — the initial script gate. For every page in dist, walk the script graph the browser
// fetches before it can respond to a click and fail if a page carries more than it should. This is
// what catches a heavy engine drifting back to a top-level import: the page still works, it just
// quietly ships half a megabyte first.
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { graphBytes, islandEntry } from './lib/graph.mjs';

const root = new URL('../../', import.meta.url).pathname;
const dist = join(root, 'dist');

/** Budgets are on the uncompressed script a page loads before any interaction. */
const PAGE_BUDGET_BYTES = 200 * 1024;
const SHELL_BUDGET_BYTES = 120 * 1024;

const rows = [];
const failures = [];

const toolsDir = join(dist, 'tools');
if (!existsSync(toolsDir)) {
  console.error('UI-G12 failed — no built tool pages found. Run `npm run build` first.');
  process.exit(1);
}

for (const id of await readdir(toolsDir)) {
  const pageDir = join(toolsDir, id);
  if (!existsSync(join(pageDir, 'index.html'))) continue;
  const entry = await islandEntry(pageDir, dist);
  if (!entry) continue;
  const bytes = await graphBytes(entry);
  rows.push({ id, bytes });
  if (bytes > PAGE_BUDGET_BYTES) failures.push({ id, bytes, budget: PAGE_BUDGET_BYTES });
}

// The home page and the other non-tool pages carry the shell plus the catalogue only.
for (const relative of ['index.html', 'offline/index.html']) {
  const path = join(dist, relative);
  if (!existsSync(path)) continue;
  const html = await readFile(path, 'utf8');
  const scripts = [...html.matchAll(/src="(\/_astro\/[^"]+\.js)"/g)].map((m) => join(dist, m[1].replace(/^\//, '')));
  let total = 0;
  for (const script of scripts) total += await graphBytes(script);
  if (total > SHELL_BUDGET_BYTES) failures.push({ id: relative, bytes: total, budget: SHELL_BUDGET_BYTES });
}

if (rows.length === 0) {
  console.error('UI-G12 failed — no island entries found. Run `npm run build` first.');
  process.exit(1);
}

const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;

if (failures.length > 0) {
  console.error(`UI-G12 failed — ${failures.length} page(s) over budget:`);
  for (const failure of failures) {
    console.error(`  ${failure.id}: ${kb(failure.bytes)} of script, budget ${kb(failure.budget)}`);
  }
  console.error(
    'A heavy engine belongs behind an await import() inside the function that needs it, not at the top of a module.',
  );
  process.exit(1);
}

rows.sort((a, b) => b.bytes - a.bytes);
const heaviest = rows[0];
const gzip = gzipSync(await readFile(await islandEntry(join(toolsDir, heaviest.id), dist))).length;
console.log(
  `UI-G12 pass — ${rows.length} tool pages under ${kb(PAGE_BUDGET_BYTES)} of initial script; heaviest is ${heaviest.id} at ${kb(heaviest.bytes)} (${Math.round(gzip / 1024)} KB gzipped for its entry alone).`,
);
