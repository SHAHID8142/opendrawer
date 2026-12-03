#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Which source stylesheet each page actually needs, by testing every rule's selector against that
// page's DOM. This is the instrument that stopped two wrong splits: a class-name count said 55% of
// the CSS was unused on tool pages, and selector matching said almost none of it is.
//
// Run against a served build: start `npm run preview`, then `node scripts/css-needs.mjs`.
import { chromium } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Which source stylesheet a page actually needs, by testing each rule's selector against that
 * page's DOM. Class-name matching lies — `.panel` is defined in text-tools.css but draws cards on
 * every page — so the selector is the smallest honest unit. A rule counts as used when its
 * rightmost compound matches an element here, with pseudo-classes and pseudo-elements stripped
 * because `:hover` and `::before` cannot be queried directly.
 */
const dist = 'dist';
const base = process.env.BASE ?? 'http://127.0.0.1:4323';

const ROUTES = [
  ['home', '/'],
  ['privacy', '/privacy'],
  ['offline', '/offline'],
  ['pdf-tool', '/tools/merge-pdf'],
  ['text-tool', '/tools/text-encode'],
  ['image-tool', '/tools/compress-image'],
  ['audio-tool', '/tools/convert-media'],
  ['code-tool', '/tools/qr-code'],
];

const sheets = [
  ...readdirSync('src/styles').filter((n) => n.endsWith('.css')).map((n) => `src/styles/${n}`),
  ...readdirSync('src/styles/ui').filter((n) => n.endsWith('.css')).map((n) => `src/styles/ui/${n}`),
];

const selectorOf = (rule) => rule.slice(0, rule.indexOf('{')).trim();
const bodyOf = (rule) => rule.slice(rule.indexOf('{') + 1, rule.lastIndexOf('}'));
const sizeOf = (rule) => Buffer.byteLength(rule);

/** Every top-level and @media/@supports rule, flattened to selector + body pairs. */
function rulesOf(css) {
  const out = [];
  const walk = (source) => {
    let i = 0;
    while (i < source.length) {
      const open = source.indexOf('{', i);
      if (open < 0) break;
      const prelude = source.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < source.length && depth > 0) {
        if (source[j] === '{') depth += 1;
        else if (source[j] === '}') depth -= 1;
        j += 1;
      }
      const inner = source.slice(open + 1, j - 1);
      if (prelude.startsWith('@media') || prelude.startsWith('@supports') || prelude.startsWith('@layer')) {
        walk(inner);
      } else if (prelude.startsWith('@')) {
        // @keyframes and @font-face: not selectors, counted against the file as a whole.
        out.push({ selector: null, rule: `${prelude}{${inner}}` });
      } else {
        for (const selector of prelude.split(',')) out.push({ selector: selector.trim(), rule: `${selector}{${inner}}` });
      }
      i = j;
    }
  };
  walk(css);
  return out;
}

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const results = new Map();

for (const [name, route] of ROUTES) {
  await page.goto(`${base}${route}`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  const used = await page.evaluate(
    ({ sheets, rulesBySheet }) => {
      const used = new Map();
      for (const sheet of sheets) {
        for (const entry of rulesBySheet[sheet]) {
          if (entry.selector === null) continue;
          // Rightmost compound without pseudo-classes: `a:hover > b::before` → `b`.
          const target = entry.selector
            .split(/[\s>+~]+/)
            .filter(Boolean)
            .pop()
            ?.replace(/::?[a-zA-Z-]+(\([^)]*\))?/g, '') ?? '';
          if (target === '') continue;
          try {
            if (document.querySelector(target) !== null) used.set(sheet, (used.get(sheet) ?? 0) + entry.bytes);
          } catch {
            // Selectors the browser rejects here (e.g. `:has()` with unsupported args) are skipped.
          }
        }
      }
      return [...used];
    },
    {
      sheets,
      rulesBySheet: Object.fromEntries(
        sheets.map((sheet) => [
          sheet,
          rulesOf(readFileSync(sheet, 'utf8')).map((entry) => ({
            selector: entry.selector,
            bytes: sizeOf(entry.rule),
          })),
        ]),
      ),
    },
  );
  results.set(name, new Map(used));
  process.stdout.write(`measured ${name}\n`);
}
await browser.close();

const rows = [];
for (const sheet of sheets) {
  const total = rulesOf(readFileSync(sheet, 'utf8')).reduce((sum, entry) => sum + sizeOf(entry.rule), 0);
  const cells = [];
  let usedOn = 0;
  for (const [name] of ROUTES) {
    const used = results.get(name)?.get(sheet) ?? 0;
    const share = total > 0 ? used / total : 0;
    if (share > 0.05) usedOn += 1;
    cells.push(`${name}:${Math.round(share * 100)}%`);
  }
  rows.push({ sheet, total, usedOn, cells });
}

rows.sort((a, b) => a.usedOn - b.usedOn || b.total - a.total);
for (const row of rows) {
  console.log(`${row.sheet.replace('src/styles/', '').padEnd(26)} ${String(Math.round((row.total / 1024) * 10) / 10).padStart(5)} KB  ${row.cells.join(' ')}`);
}
