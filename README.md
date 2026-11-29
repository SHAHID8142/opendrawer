# OpenDrawer

Everyday file tools that run inside the visitor's browser: PDF, images, audio and video, text and
data, and a small set of everyday calculators.

Every tool runs **on the device**. Files are never uploaded, there is no account, no advertising,
no payment, no file-size limit and no daily cap. Turn off the internet after the page loads and it
keeps working.

> Status: **eighty-three tools live** across seven categories — documents (51), images (6), audio &
> video (4), text & data (7), everyday calculators (7), codes (2) and office files (6). Everything
> below is shipped, tested and documented; the remaining ideas live in `docs/06-roadmap.md`.

---

## Why this exists

The popular "free PDF" sites upload your passport scan, ID card, bank statement or medical letter
to a server you know nothing about, then meter you, watermark the output, or push a subscription.
That is a strange default for what is fundamentally a local file transformation.

Modern browsers can do this work locally. The engines are open source, mature and small enough to
load on demand. So the honest version is possible: **the file never moves.**

Two consequences follow, and both are promised on every page of the site:

1. **Privacy is structural, not a policy.** There is no server to leak from. Anyone can verify it
   by opening the browser's network tab, or by switching off Wi-Fi.
2. **There is nothing to pay for.** Static hosting is free; there is no compute bill, no storage
   bill, no user database, no analytics bill.

---

## The promise, in six lines

| Promise | How it is guaranteed |
| --- | --- |
| Files never leave the device | No upload endpoint exists; the CSP allows same-origin requests only |
| No account, no sign-in | There is no user model and no database |
| No ads, no tracking, no cookies | No third-party scripts or fonts; no analytics of any kind |
| No file-size limit | No server quota; only the browser's own memory, and each tool states its caps |
| No watermark, no "premium" | There is no payment code path in the repository |
| Open source, self-hostable | AGPL-3.0; anyone can clone and deploy it |

---

## What is live

| Category | Tools |
| --- | --- |
| **Documents** | inspect, create, merge, split, extract, delete, reorder, duplicate, rotate, crop, resize, n-up, booklet, split by bookmarks, page numbers, watermark, stamp, Bates numbers, insert blanks, attachments, fill forms, form builder, flatten, sign, dates, add text, add image, annotate, whiteout, edit text, edit metadata, compare, redact, sanitise, repair, protect, unlock, compress, compress to a size, OCR, extract text, PDF → images / Markdown / HTML / Word / long image, extract images, HTML → PDF, text → PDF, scan → PDF |
| **Images** | compress, resize, crop, rotate, convert, favicon package |
| **Audio & video** | convert, trim, extract audio, video → GIF |
| **Text & data** | writing check, transform, statistics, diff, image → text, JSON formatter, CSV ↔ JSON |
| **Everyday** | units, dates, time zones, loan, BMI, tip split, password generator, QR codes |

Every tool page states what it cannot do, next to the result, before you run it.

---

## What is in this repository

```
README.md                       you are here
LICENSE                         full AGPL-3.0 text
LICENSE-NOTICE.md               licence decision, in plain language
AGENTS.md                       hard rules for any AI coding agent working in this repo
CONTRIBUTING.md                 how to add a tool, PR checklist
THIRD-PARTY-NOTICES.md          every dependency, its licence and its obligations
mcp.example.json                MCP server template for AI-assisted development
skills/pdf-tools/SKILL.md       project skill teaching the "one tool = one folder" pattern
.agents/skills/                 Addy Osmani's Agent Skills (MIT), the workflow framework (§0 of AGENTS.md)

src/pages/                      one static page per route; Astro renders them all at build time
src/tools/<id>/                 one folder per tool: Tool.tsx (UI) + engine/pure modules
src/components/                 shared UI: file drop, previews, workbenches, glyphs
src/lib/                        shared pure helpers (PDF text, media engine, colour, ZIP, …)
src/styles/                     design tokens and the layered CSS for every surface
scripts/                        build-time asset copies and the executable quality gates
tests/unit/                     node --test suites, one per tool, including malformed input
tests/gates.spec.ts             Playwright: axe, viewports, target size, no off-origin requests
public/                         headers, manifest, service worker, dictionaries, brand assets
docs/01-product-plan.md         vision, users, principles, non-goals, success criteria
docs/02-tool-catalog.md         every tool, its engine, licence and known limits
docs/03-architecture.md         stack, module layout, workers, WASM budgets, hosting, security
docs/04-licensing.md            why AGPL-3.0, dependency licence table, obligations
docs/05-limitations.md          the user-facing honesty copy (and why each limit exists)
docs/06-roadmap.md              what is shipped and what comes next
docs/07-setup-and-tooling.md    developer setup, MCP + skills installation, verification
docs/08-phase1-build-plan.md    how phase 1 was built, with proof of done
docs/09-ui-ux-design-system.md  principles, tokens, components, a11y gates
docs/10-scope-and-taxonomy.md   categories, deliberate exclusions, how to add a tool
docs/11-brand-assets.md         logo files, colour rules, clear space, social and app icons
```

Read in this order: `01-product-plan` → `02-tool-catalog` → `03-architecture` →
`04-licensing` → `07-setup-and-tooling`. `AGENTS.md` is binding for any change.

---

## Run it

```bash
npm install
npm run dev          # http://localhost:4321
npm run gates        # tokens, contrast, copy, size, typecheck, unit tests, build, Playwright
npm run test:unit    # node --test, no browser needed
```

`npm run build` copies the OCR models, PDF.js standard fonts and the ffmpeg core into `public/`
first; those binaries are generated from npm packages and never committed.

---

## Self-hosting

The output is a folder of static files. `npm run build` writes it to `dist/`.

1. `npm run build`.
2. Upload `dist/` to any static host — Cloudflare Pages, Netlify, GitHub Pages, S3, nginx.
3. Set `SITE_URL` before building (`SITE_URL=https://your.domain npm run build`) so canonical
   URLs, Open Graph tags and `sitemap.xml` point at your domain.
4. Hosts that read a `_headers` file get the full policy from `public/_headers`. On hosts that do
   not, the per-page `<meta http-equiv="content-security-policy">` still applies the main rules;
   only `frame-ancestors` needs a real header.

There is no server component, no database, no environment variable holding a secret, and nothing
to scale.

---

## Verifying the privacy claim

1. Open any tool, then open the browser's Network tab and clear it.
2. Process a file. Every request you see is `/_astro/…`, `/ocr/…`, `/ffmpeg/…` or `/standard-fonts/…`
   from the same origin — the engines themselves.
3. Switch off Wi-Fi and process another file. It still works.

The Playwright gate asserts the same thing automatically: no request in any tool flow may leave
the origin.

---

## Licence

**AGPL-3.0-or-later.** Free to use, study, share and modify; if you run a modified version as a
network service you must publish your changes. See `docs/04-licensing.md`.

---

## Contributing

Read `CONTRIBUTING.md`. Adding a tool means adding one folder: it must declare its engine, its
limitations, and a fixture to test against. The definition of done includes "the browser makes
zero off-origin requests while the tool runs" and "the limits are on the page before the run".

---

## Name check

`OpenDrawer` was chosen after a quick availability check (AnyKit, EveryTool, PaperPilot, Docsmith
and openDesk are all taken). **Before the first public release, confirm the GitHub organisation
name, the domain, and run a proper trademark check** in your own jurisdiction. This document does
not constitute legal clearance.
