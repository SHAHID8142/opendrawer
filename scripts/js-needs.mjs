#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Which pages ship script that never runs before the visitor does anything. UI-G12 counts the
// bytes a page loads; this counts how many of those bytes are dead on arrival — functions the
// browser parsed and compiled that the load path never called. A page at a high share is a page
// whose island is fetching work it could defer behind the first interaction.
//
// Run against a served build: start `npm run preview`, then `node scripts/js-needs.mjs`.
import { chromium } from '@playwright/test';

const base = process.env.BASE ?? 'http://127.0.0.1:4323';

/** A sample of pages rather than all 100: the shape is per family, not per tool. */
const ROUTES = [
  ['home', '/'],
  ['privacy', '/privacy'],
  ['offline', '/offline'],
  ['pdf-merge', '/tools/merge-pdf'],
  ['pdf-edit', '/tools/edit-text'],
  ['pdf-render', '/tools/pdf-to-image'],
  ['text-tool', '/tools/text-encode'],
  ['image-tool', '/tools/compress-image'],
  ['audio-tool', '/tools/convert-media'],
  ['code-tool', '/tools/qr-code'],
  ['office-tool', '/tools/csv-to-xlsx'],
  ['ocr-tool', '/tools/ocr-pdf'],
];

/**
 * Functions with `count === 0` are code the load path never entered. Nested dead functions are
 * folded into their dead parent, so the same bytes are not counted twice.
 */
function deadBytes(functions) {
  const dead = functions
    .filter((fn) => fn.count === 0)
    .map((fn) => [fn.ranges[0].startOffset, fn.ranges[0].endOffset])
    .sort((a, b) => a[0] - b[0] || b[1] - a[1]);

  let total = 0;
  let coveredTo = -1;
  for (const [start, end] of dead) {
    const from = Math.max(start, coveredTo);
    if (end > from) total += end - from;
    coveredTo = Math.max(coveredTo, end);
  }
  return total;
}

const rows = [];
for (const [name, route] of ROUTES) {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.startPreciseCoverage', { callCount: false, detailed: true });
  await page.goto(`${base}${route}`, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const { result } = await cdp.send('Profiler.takePreciseCoverage');
  await browser.close();

  let shipped = 0;
  let dead = 0;
  for (const script of result) {
    if (!script.url.includes('/_astro/')) continue;
    shipped += script.functions.reduce((sum, fn) => Math.max(sum, fn.ranges[0].endOffset), 0);
    dead += deadBytes(script.functions);
  }
  rows.push({ name, shipped, dead, share: shipped > 0 ? dead / shipped : 0 });
  console.log(
    `${name.padEnd(12)} ${String(Math.round(shipped / 1024)).padStart(4)} KB of island script, ${String(Math.round(dead / 1024)).padStart(3)} KB never entered (${Math.round((dead / shipped) * 100)}%)`,
  );
}

rows.sort((a, b) => b.share - a.share);
console.log(`\nmost dead on load: ${rows.map((row) => `${row.name} ${Math.round(row.share * 100)}%`).join(', ')}`);
