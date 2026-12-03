#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// UI-G13 — the page weight gate. UI-G12 watches the island's scripts; this one watches everything
// else a page makes the browser download before it is usable: the HTML itself, every stylesheet,
// icon, manifest and declared script, and the static graph behind each script. A page that quietly
// grows a 60 KB stylesheet or preloads an engine chunk fails here.
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { componentEntry, declaredResources, rendererEntry, staticFiles, sizeOf } from './lib/graph.mjs';

const root = new URL('../../', import.meta.url).pathname;
const dist = join(root, 'dist');

/**
 * Everything a page downloads before use, uncompressed. The floor is the shared hydration renderer
 * (~208 KB) plus the HTML and stylesheet, which is why this sits above the per-page script budget.
 */
const PAGE_BUDGET_BYTES = 450 * 1024;
/** One resource bigger than this on the critical path is a design problem, not a budget question. */
const RESOURCE_BUDGET_BYTES = 150 * 1024;

async function pages() {
  const found = [];
  const toolsDir = join(dist, 'tools');
  if (existsSync(toolsDir)) {
    for (const id of await readdir(toolsDir)) {
      if (existsSync(join(toolsDir, id, 'index.html'))) found.push({ id, dir: join(toolsDir, id) });
    }
  }
  for (const relative of ['', 'privacy', 'offline', 'es', 'ar']) {
    const dir = join(dist, relative);
    if (existsSync(join(dir, 'index.html'))) found.push({ id: relative === '' ? 'home' : relative, dir });
  }
  return found;
}

const rows = [];
const failures = [];

for (const page of await pages()) {
  const htmlBytes = await sizeOf(join(page.dir, 'index.html'));
  const html = await readFile(join(page.dir, 'index.html'), 'utf8');
  const seen = new Set();
  let total = htmlBytes;

  for (const url of declaredResources(html)) {
    const file = join(dist, url.replace(/^\//, ''));
    for (const part of await staticFiles(file)) {
      if (seen.has(part)) continue;
      seen.add(part);
      const bytes = await sizeOf(part);
      total += bytes;
      if (bytes > RESOURCE_BUDGET_BYTES) {
        failures.push({ id: page.id, reason: `${url} is ${Math.round(bytes / 1024)} KB on its own` });
      }
    }
  }

  const entry = await componentEntry(page.dir, dist);
  if (entry) {
    for (const part of await staticFiles(entry)) {
      if (seen.has(part)) continue;
      seen.add(part);
      total += await sizeOf(part);
    }
  }

  // The hydration renderer is only ever named in an attribute, never in src=, so a src-only sweep
  // misses the largest script on the page.
  const renderer = await rendererEntry(page.dir, dist);
  if (renderer) {
    for (const part of await staticFiles(renderer)) {
      if (seen.has(part)) continue;
      seen.add(part);
      total += await sizeOf(part);
    }
  }

  rows.push({ id: page.id, bytes: total, htmlBytes });
  if (total > PAGE_BUDGET_BYTES) {
    failures.push({ id: page.id, reason: `${Math.round(total / 1024)} KB, budget ${Math.round(PAGE_BUDGET_BYTES / 1024)} KB` });
  }
}

if (rows.length === 0) {
  console.error('UI-G13 failed — no built pages found. Run `npm run build` first.');
  process.exit(1);
}

if (failures.length > 0) {
  const grouped = new Map();
  for (const failure of failures) {
    const list = grouped.get(failure.id) ?? [];
    list.push(failure.reason);
    grouped.set(failure.id, list);
  }
  console.error(`UI-G13 failed — ${grouped.size} page(s) over budget:`);
  const shown = [...grouped].slice(0, 10);
  for (const [id, reasons] of shown) console.error(`  ${id}: ${reasons.join('; ')}`);
  if (grouped.size > shown.length) console.error(`  …and ${grouped.size - shown.length} more`);
  console.error('Trim the HTML, split the stylesheet, or move the asset behind an await import().');
  process.exit(1);
}

rows.sort((a, b) => b.bytes - a.bytes);
const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
const [first, second, third] = rows;
const gzipped = gzipSync(await readFile(join(dist, 'index.html'))).length;
console.log(
  `UI-G13 pass — ${rows.length} pages under ${kb(PAGE_BUDGET_BYTES)} each; heaviest are ${first.id} at ${kb(first.bytes)} (${kb(first.htmlBytes)} of it HTML), ${second.id} at ${kb(second.bytes)}, ${third.id} at ${kb(third.bytes)}. Home page gzips to ${kb(gzipped)}.`,
);
