// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared build-graph reading for the bundle gates: which chunks a page loads before any click.
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Static import edges of a built chunk. Minified output is one line, so nothing may be anchored. */
export function importsOf(source) {
  const found = new Set();
  // Relative specifiers always start `./` or `../`; an earlier pattern demanded a non-slash after
  // the dot and matched nothing, so every gate counted entry files alone.
  const RELATIVE = /(\.{1,2}\/[^"']+)/.source;
  for (const pattern of [
    new RegExp(`\\bfrom\\s*["']${RELATIVE}["']`, 'g'), // import/export … from "…"
    new RegExp(`\\bimport\\s*["']${RELATIVE}["']`, 'g'), // side-effect import "…"
  ]) {
    for (const match of source.matchAll(pattern)) found.add(match[1]);
  }
  return [...found];
}

/** Size of one file, or 0 when it is missing (an unresolved chunk must not crash a gate). */
export async function sizeOf(path) {
  try {
    return (await stat(path)).size;
  } catch {
    return 0;
  }
}

/** Every file reachable from `entry` by static imports, as absolute paths. */
export async function staticFiles(entry, seen = new Set()) {
  if (seen.has(entry) || !existsSync(entry)) return seen;
  seen.add(entry);
  for (const specifier of importsOf(await readFile(entry, 'utf8'))) {
    await staticFiles(join(entry, '..', specifier), seen);
  }
  return seen;
}

/** Total uncompressed bytes of the static graph rooted at one entry chunk. */
export async function graphBytes(entry) {
  let total = 0;
  for (const file of await staticFiles(entry)) total += await sizeOf(file);
  return total;
}

/**
 * The chunks a page boots, split by who owns them. `<astro-island>` carries `component-url` (the
 * tool's own entry) and `renderer-url` (the hydration runtime). Walking only the first under-counted
 * every island page by ~208 KB — the renderer is the largest script on the page and no tool author
 * controls it, so the two are budgeted separately.
 */
export async function entryFor(pageDir, dist, attribute) {
  const html = await readFile(join(pageDir, 'index.html'), 'utf8');
  const match = html.match(new RegExp(`${attribute}="(\\/_astro\\/[^"]+)"`));
  // The URL is absolute from the site root, not from the page's folder.
  return match ? join(dist, match[1].replace(/^\//, '')) : null;
}

/** The tool's own island entry, or null for a page without one. */
export function componentEntry(pageDir, dist) {
  return entryFor(pageDir, dist, 'component-url');
}

/** The hydration runtime every island shares, or null for a page without an island. */
export function rendererEntry(pageDir, dist) {
  return entryFor(pageDir, dist, 'renderer-url');
}

/** Total initial script for a page: the tool's entry and the renderer, deduped. */
export async function pageScriptBytes(pageDir, dist) {
  const seen = new Set();
  let total = 0;
  for (const entry of [await componentEntry(pageDir, dist), await rendererEntry(pageDir, dist)]) {
    if (!entry) continue;
    for (const file of await staticFiles(entry)) {
      if (seen.has(file)) continue;
      seen.add(file);
      total += await sizeOf(file);
    }
  }
  return total;
}

/** Files a page declares in its head or body: stylesheets, scripts, preloads, icons. */
export function declaredResources(html) {
  const found = new Set();
  for (const match of html.matchAll(/<(?:link|script|img|source)\b[^>]*?\b(?:href|src)="(\/[^"]+)"/g)) {
    found.add(match[1]);
  }
  return [...found];
}
