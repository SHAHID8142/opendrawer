#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// UI-G11 — SEO and shareability gate over the built site. Every route must have one h1, a
// unique title that fits a result line, a description that fits a snippet, a canonical URL,
// social images, parseable structured data, and a place in robots.txt and sitemap.xml.
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const dist = join(root, 'dist');
const TITLE_MAX = 62;
const DESCRIPTION_MIN = 70;
const DESCRIPTION_MAX = 160;

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const pages = [];
  for (const entry of entries) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) pages.push(...(await walk(full)));
    else if (entry.name === 'index.html') pages.push(full);
  }
  return pages;
}

function meta(html, pattern) {
  return pattern.exec(html)?.[1] ?? '';
}

const failures = [];
const titles = new Map();
const pages = await walk(dist);

if (pages.length === 0) failures.push('dist/ has no pages — run npm run build first');

for (const file of pages) {
  const route = `/${relative(dist, file).replace(/\/?index\.html$/, '')}`.replace(/\/$/, '') || '/';
  const label = route;
  const html = await readFile(file, 'utf8');

  const title = meta(html, /<title>([\s\S]*?)<\/title>/);
  const description = meta(html, /<meta name="description" content="([^"]*)"/);
  const canonical = meta(html, /<link rel="canonical" href="([^"]*)"/);
  const robots = meta(html, /<meta name="robots" content="([^"]*)"/);
  const h1Count = (html.match(/<h1[\s>]/g) ?? []).length;
  const noindex = robots.includes('noindex');

  if (title === '') failures.push(`${label}: no <title>`);
  else if (title.length > TITLE_MAX) failures.push(`${label}: title is ${title.length} characters (max ${TITLE_MAX})`);
  else if (titles.has(title)) failures.push(`${label}: title duplicates ${titles.get(title)}`);
  else titles.set(title, label);

  if (description === '') failures.push(`${label}: no meta description`);
  else if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) {
    failures.push(`${label}: description is ${description.length} characters (${DESCRIPTION_MIN}–${DESCRIPTION_MAX})`);
  }
  if (description.includes('  ')) failures.push(`${label}: double space in the description`);

  if (!noindex) {
    if (!/^https:\/\/[^/]+\//.test(canonical)) failures.push(`${label}: canonical is missing or not absolute`);
    if (h1Count !== 1) failures.push(`${label}: ${h1Count} h1 elements (exactly one is required)`);
    if (!html.includes('property="og:image"')) failures.push(`${label}: no og:image`);
    if (!html.includes('name="twitter:card"')) failures.push(`${label}: no twitter:card`);
  }

  const jsonLdBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  for (const block of jsonLdBlocks) {
    try {
      const parsed = JSON.parse(block[1]);
      if (!parsed['@context']) failures.push(`${label}: a JSON-LD block has no @context`);
    } catch {
      failures.push(`${label}: a JSON-LD block is not valid JSON`);
    }
  }
}

// robots.txt and sitemap.xml must exist and agree with each other.
const robotsTxt = await readFile(join(dist, 'robots.txt'), 'utf8').catch(() => '');
if (!robotsTxt.includes('Sitemap:')) failures.push('robots.txt is missing or has no Sitemap line');
if (robotsTxt.includes('Disallow: /\n')) failures.push('robots.txt disallows the whole site');

const sitemap = await readFile(join(dist, 'sitemap.xml'), 'utf8').catch(() => '');
if (sitemap === '') failures.push('sitemap.xml is missing');
else {
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname.replace(/\/$/, '') || '/');
  for (const file of pages) {
    const route = `/${relative(dist, file).replace(/\/?index\.html$/, '')}`.replace(/\/$/, '') || '/';
    if (route === '/offline') continue;
    const html = await readFile(file, 'utf8');
    if (html.includes('name="robots" content="noindex')) continue;
    if (!locs.includes(route)) failures.push(`sitemap.xml does not list ${route}`);
  }
}

if (failures.length > 0) {
  console.error(`UI-G11 failed — ${failures.length} search/share problem(s):`);
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

console.log(`UI-G11 pass — ${pages.length} pages have unique titles, fitting descriptions, canonicals, social tags and structured data.`);
