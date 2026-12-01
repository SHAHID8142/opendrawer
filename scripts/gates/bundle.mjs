#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// UI-G12 — the initial bundle gate. For every page in dist, walk the script graph the browser
// fetches before it can respond to a click and fail if a page carries more than it should. This is
// what catches a heavy engine drifting back to a top-level import: the page still works, it just
// quietly ships half a megabyte first.
import { readdir, readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = new URL('../../', import.meta.url).pathname;
const dist = join(root, 'dist');

/** Budgets are on the uncompressed script the page loads before any interaction. */
const PAGE_BUDGET_BYTES = 200 * 1024;

// Shared app shell, counted against every page: the Astro runtime, the island client and the
// switcher are on the page no matter which tool it is.
const SHELL_BUDGET_BYTES = 120 * 1024;

async function filesize(path) {
  try {
    return (await stat(path)).size;
  } catch {
    return 0;
  }
}

function importsOf(source) {
  const found = new Set();
  // Static edges only. Minified output puts everything on one line, so nothing here may be anchored
  // to a line start, and `import("./x.js")` is a lazy edge — the quote that follows import rules it out.
  for (const match of source.matchAll(/\bfrom\s*"(\.\/[^"]+)"/g)) found.add(match[1]);
  for (const match of source.matchAll(/\bfrom\s*'(\.[^']+)'/g)) found.add(match[1]);
  for (const match of source.matchAll(/\bimport\s*"(\.\/[^"]+)"/g)) found.add(match[1]);
  for (const match of source.matchAll(/\bimport\s*'(\.[^']+)'/g)) found.add(match[1]);
  return [...found];
}

const cache = new Map();

/** Total bytes of the static import graph rooted at one entry chunk. */
async function graphBytes(entry, seen = new Set()) {
  if (seen.has(entry)) return 0;
  seen.add(entry);
  if (!existsSync(entry)) return 0;
  if (cache.has(entry)) return cache.get(entry);
  const source = await readFile(entry, 'utf8');
  let total = (await filesize(entry));
  cache.set(entry, total);
  for (const specifier of importsOf(source)) {
    const next = join(entry, '..', specifier);
    total += await graphBytes(next, seen);
  }
  cache.set(entry, total);
  return total;
}

async function entryFor(pageDir) {
  const html = await readFile(join(pageDir, 'index.html'), 'utf8');
  const match = html.match(/component-url="(\/_astro\/[^"]+)"/);
  return match ? join(dist, match[1].replace(/^\//, '')) : null;
}

const toolsDir = join(dist, 'tools');
const failures = [];
const rows = [];

for (const id of await readdir(toolsDir)) {
  const pageDir = join(toolsDir, id);
  if (!existsSync(join(pageDir, 'index.html'))) continue;
  const entry = await entryFor(pageDir);
  if (!entry) continue;
  const bytes = await graphBytes(entry);
  rows.push({ id, bytes });
  if (bytes > PAGE_BUDGET_BYTES) failures.push({ id, bytes });
}

// The home page and the other non-tool pages carry the shell plus the catalogue only.
for (const relative of ['index.html', 'offline/index.html']) {
  const path = join(dist, relative);
  if (!existsSync(path)) continue;
  const html = await readFile(path, 'utf8');
  const scripts = [...html.matchAll(/src="(\/_astro\/[^"]+\.js)"/g)].map((m) => join(dist, m[1].replace(/^\//, '')));
  let total = 0;
  const seen = new Set();
  for (const script of scripts) total += await graphBytes(script, seen);
  if (total > SHELL_BUDGET_BYTES) {
    failures.push({ id: relative, bytes: total, budget: SHELL_BUDGET_BYTES });
  }
}

if (rows.length === 0) {
  console.error('UI-G12 failed — no built tool pages found. Run `npm run build` first.');
  process.exit(1);
}

rows.sort((a, b) => b.bytes - a.bytes);
const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;

if (failures.length > 0) {
  console.error(`UI-G12 failed — ${failures.length} page(s) over budget:`);
  for (const failure of failures) {
    const budget = failure.budget ?? PAGE_BUDGET_BYTES;
    console.error(`  ${failure.id}: ${kb(failure.bytes)} of script, budget ${kb(budget)}`);
  }
  console.error(
    'A heavy engine belongs behind an await import() inside the function that needs it, not at the top of a module.',
  );
  process.exit(1);
}

const heaviest = rows[0];
const gzip = gzipSync(await readFile(await entryFor(join(toolsDir, heaviest.id)))).length;
console.log(
  `UI-G12 pass — ${rows.length} tool pages under ${kb(PAGE_BUDGET_BYTES)} of initial script; heaviest is ${heaviest.id} at ${kb(heaviest.bytes)} (${Math.round(gzip / 1024)} KB gzipped for its entry alone).`,
);
