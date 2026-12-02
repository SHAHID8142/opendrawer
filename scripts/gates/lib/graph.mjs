// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared build-graph reading for the bundle gates: which chunks a page loads before any click.
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Static import edges of a built chunk. Minified output is one line, so nothing may be anchored. */
export function importsOf(source) {
  const found = new Set();
  // `import("./x.js")` is a lazy edge — the quote that follows `import` rules it out.
  for (const match of source.matchAll(/\bfrom\s*"(\.[^/][^"]*)"/g)) found.add(match[1]);
  for (const match of source.matchAll(/\bfrom\s*'(\.[^']+)'/g)) found.add(match[1]);
  for (const match of source.matchAll(/\bimport\s*"(\.[^"]+)"/g)) found.add(match[1]);
  for (const match of source.matchAll(/\bimport\s*'(\.[^']+)'/g)) found.add(match[1]);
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

/** The island entry chunk a page boots from, or null for a page without one. */
export async function islandEntry(pageDir, dist) {
  const html = await readFile(join(pageDir, 'index.html'), 'utf8');
  const match = html.match(/component-url="(\/_astro\/[^"]+)"/);
  // The URL is absolute from the site root, not from the page's folder.
  return match ? join(dist, match[1].replace(/^\//, '')) : null;
}

/** Files a page declares in its head or body: stylesheets, scripts, preloads, icons. */
export function declaredResources(html) {
  const found = new Set();
  for (const match of html.matchAll(/<(?:link|script|img|source)\b[^>]*?\b(?:href|src)="(\/[^"]+)"/g)) {
    found.add(match[1]);
  }
  return [...found];
}
