# 03 — Architecture

## Shape of the system

```
Static site (Astro + React islands)  ──►  CDN / static host  ──►  browser tab
                                                              │
                                            ┌─────────────────┴─────────────────┐
                                            │  main thread: UI, routing, state   │
                                            └─────────────────┬─────────────────┘
                                                              │ postMessage
                                            ┌─────────────────┴─────────────────┐
                                            │  Web Worker(s): engines, canvases  │
                                            └───────────────────────────────────┘
```

There is no server, no API, no database, no queue. The "backend" is the visitor's CPU.

## Stack

| Concern | Choice | Note |
| --- | --- | --- |
| Framework | **Astro 7** (content + routing) with **React 19 islands** for tool UI, TypeScript strict | Pages are HTML; React runs only inside the tool that needs it |
| Build | Vite (via Astro) | Same fast build, static HTML per route |
| Routing | File-based routes, one **statically generated page** per tool (`/tools/<id>`) | No SPA fallback, no soft 404s |
| Styling | Plain CSS + tokens (`src/styles/tokens.css`, `base.css`, `layout.css`, `patterns.css`, `ui/*`, rules in `09-ui-ux-design-system.md`) | No CSS-in-JS runtime, no UI kit bloat |
| State | Local component state + URL params | No global store |
| i18n | `i18next` with JSON catalogues, lazy-loaded | Added in phase 3; keep strings out of components from day one |
| PWA | `vite-plugin-pwa` via the Astro integration (phase 2) | Precache the shell; engines cached on first use |
| Tests | `node:test` for pure engine/fixture tests; Playwright with `@axe-core/playwright` for the UI gates and network assertions | Unit tests run without a DOM; UI gates run against the built site |
| Hosting | Cloudflare Workers static assets (or Pages, Netlify, GitHub Pages) | Pure static; any host works |

## Rendering model and SEO

This is the reason the framework is Astro rather than a Vite SPA, so it is a constraint, not a
preference.

- Every route is **rendered to HTML at build time**. A crawler, a link preview, an AI crawler or a
  reader with JavaScript disabled receives the title, description, `h1`, the tool's explanation,
  its limits and its FAQ as text — before a single byte of JavaScript runs.
- React hydrates **only the tool island** on the page it belongs to (`client:load`), so a
  content page ships no React at all. Engines load from inside that island, on first use.
- The home page, `/tools/<id>`, `/privacy` and the sitemap are all static files. There is no SPA
  fallback, so an unknown path is a real 404 rather than a 200 with an empty shell.
- Each tool page carries its own hand-written `<title>`, meta description, canonical URL, Open
  Graph tags and `SoftwareApplication` / `FAQPage` structured data in `src/pages/tools/<id>.astro`.
- `sitemap.xml` and `robots.txt` are generated at build time, so a new tool is discoverable the
  moment it deploys.
- Gate **UI-G9** enforces it: the built page is fetched with JavaScript disabled and the heading,
  description and limits text must be present. If a tool stops being crawlable, the build fails.

Tool logic itself lives in framework-agnostic modules under `src/tools/<id>/`; the island is a
thin mount. Swapping the shell later would not require rewriting a tool.

## Module layout

```
src/
  pages/          file-based routes: index, privacy, tools/<id>.astro, sitemap.xml.ts
  layouts/        Base.astro — head, meta, canonical, theme, skip link, manifest link
  components/     shared .astro chrome (ToolHeader, LimitsNote, ToolGlyph…) and React UI
                  pieces (FileDrop, ResultPreviewButton, QuickSwitcher…)
  tools/
    <tool-id>/    Tool.tsx (the island) plus its engine modules (engine.ts, detect.ts,
                  render.ts, ocr.ts, …) — names vary per tool; logic stays inside the folder
  lib/            the tool registry (tools.ts + tool-entries-{core,edit,images}.ts), qpdf
                  worker wrapper, zip, download, format, page-range, decode-image, preview
  styles/         tokens.css (the only place literals live), base.css, layout.css,
                  patterns.css, tool-page.css, ui/ (button, field, card, feedback,
                  dropzone, dialog, table, progress, list, tool-list, catalog)
```

WASM is not vendored in the repository: the qpdf WASM ships as a hashed bundle asset via Vite
(`?url` import in `src/lib/qpdf-worker.ts`), and the Tesseract worker, cores and English model are
copied from npm packages into `public/ocr` at build time by `scripts/copy-ocr-assets.mjs`. Both are
same-origin.

Rule: a tool may import from `lib/` and `components/`, never from another tool.

## Engine loading and bundle budgets

Nothing heavy loads on the home page.

| Asset | Approx. size | When loaded |
| --- | --- | --- |
| App shell (HTML+CSS+JS, gzip) | target ≤ 150 KB | immediately |
| pdf-lib | ~450 KB parsed | the moment a tool first needs to parse or write a file, via `await import()` |
| PDF.js + worker | ~1 MB | first render/extract tool, via route-level `import()` |
| qpdf WASM | ~1.3 MB (12.2.0) | protect/unlock/repair/optimise, in a module worker |
| Tesseract core + English model | ~3 MB + ~15 MB | OCR tools only, self-hosted from `/ocr/` |
| ffmpeg.wasm core (`@ffmpeg/core`) | ~31 MB | media tools only, on the first conversion, self-hosted from `/ffmpeg/` inside a worker |

Ghostscript is not shipped; lossless qpdf optimisation and the rasterising ladder in
`compress-to-size` cover what compression exists today. ffmpeg.wasm is the one deliberate
budget exception: it is fetched only when a media tool runs, cached immutably, and the UI states
its size before the first run.

Techniques: route-level `import()`, `<link rel="preload">` only for the shell, `Cache-Control:
immutable` on hashed assets, WASM served from the same origin (never a CDN), and a visible
"preparing the engine…" state on slow connections rather than a frozen button.

`npm run gate:bundle` (UI-G12) enforces the script side: it walks the built script graph of every
page and fails when it exceeds its budget. Two chunks boot a tool page and they are budgeted
separately, because only one of them is the tool author's to shrink:

| Chunk | Named by | Budget | Today |
| --- | --- | --- | --- |
| The tool's own island entry and what it statically imports | `component-url` | 200 KB | 71 KB (yaml-json, 18 KB gzipped) |
| The hydration renderer, the same file on all 95 pages | `renderer-url` | 240 KB | 208 KB |

Both numbers were wrong until this measure existed. The walker read `component-url` and stopped, so
it reported 71 KB as "the whole initial script" while the browser fetched 246 KB — the renderer is
named in an attribute, never in `src=`, and the static-import pattern also required a non-slash
after the dot, so `from"./react.js"` matched nothing and every gate counted entry files alone. Both
are fixed and `tests/unit/graph.test.ts` holds them fixed.

`npm run gate:assets` (UI-G13) enforces the rest of the critical path — the HTML itself, the
stylesheet, icons, the manifest, every declared script and both boot chunks, each followed through
its static graph. The ceiling is 450 KB per page and 150 KB for any single resource. The heaviest
pages today are yaml-json at 382 KB and markdown-html at 379 KB, of which 208 KB is the shared
renderer; the home page carries no island and sits at 186 KB, 95 KB of it HTML that gzips to 12 KB.

What runs, not just what loads: `node scripts/js-needs.mjs` boots each page family once and asks
V8 which functions the load path entered. Every page came back at 0% dead — the island entry's
top-level runs or it would not hydrate — so there is no code to defer behind an interaction. The
transfer weight is parse and compile of a graph the page genuinely starts, which is why the budget
is on bytes rather than on a usage share.

Three payloads carry the catalogue's search text, none of them in the HTML the gate counts, all
cached network-first by the service worker:

| Payload | Size (gzipped) | When | Holds |
| --- | --- | --- | --- |
| `/tool-index.json` | 2.7 KB | home, on load | id, name, category, group, short line |
| `/tool-keywords.json` | 4.5 KB | home, after the index; palette, after its rows | id → blurb |
| `/quick-switcher.json` | 5.6 KB | palette, on first ⌘K | the same plus accent and glyph markup |

Rendering the 95 palette rows into every page cost 67 KB of HTML on all 100 pages for a dialog
most visits never open, and repeating the blurbs as `data-search` attributes cost another 15 KB on
the home page. Both are gone.

The home filter answers as soon as the small index lands and widens by itself when the blurbs
arrive, which is what lets "powerpoint" find text-to-pptx without delaying the first keystroke.
Until either fetch answers it matches the card's own text, so a failure degrades rather than
breaks search. The browser gate holds `/tool-keywords.json` back to prove that order.

Icon markup carries no presentation attributes: `fill`, `stroke`, `stroke-width` and the line caps
live once in `src/styles/ui/glyph.css` for the icon selectors. Repeating them on each of the ~300
inline `<svg>` elements cost 29 KB of HTML on the home page alone, and generated artwork — QR codes,
barcodes, page previews — keeps its own fills because it carries none of those classes.

## Threading and memory rules

- Anything over ~5 MB, or over ~50 ms of CPU, runs in a Worker.
- Use `OffscreenCanvas` inside workers for rasterisation; fall back to main-thread canvas when
  unavailable, and say so in the tool's caveat list.
- Process **one page at a time**, writing output chunks into a growing `Blob`. Never hold the
  source, the decoded bitmaps and the output simultaneously if avoidable.
- Set explicit budgets: max pages for rasterising tools, max pixels per canvas, max input size
  per tool. On breach: stop, keep the original, explain.
- Terminate and recreate a worker after a trap or a timeout; a hostile PDF must not be able to
  hang the tab.
- Single-threaded builds by default. Multithreaded FFmpeg (later phase) requires
  `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`,
  which can break third-party embeds — decide per tool, not globally.

## Security posture

- **CSP:** `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'
  blob:; img-src 'self' blob: data:; style-src 'self'; connect-src 'self'; frame-ancestors 'none';
  base-uri 'none'; form-action 'none'`.
  `connect-src 'self'` is the technical guarantee behind "nothing is uploaded" — it blocks a
  future accidental `fetch` to anywhere else.
- No `eval`, no dynamic script injection, no third-party scripts, no remote fonts.
- Never execute JavaScript embedded in a PDF; never auto-follow PDF links; never render remote
  resources referenced by a PDF.
- Files stay in memory. No `localStorage`/IndexedDB persistence of user content, ever.
- Downloads use `URL.createObjectURL` and are revoked after use.
- Signed PDFs: detect and warn before modification.
- Treat every input as hostile: fuzz the fixture corpus with truncated and oversized files.

## Routing and URLs

`/` home · `/tools/<id>` a tool · `/docs/privacy`, `/docs/limits`, `/docs/licence`, `/about`.
Tool URLs are permanent. Every page must work on first load without JavaScript errors when the
heavy engines fail to download (degrade to a clear message plus a retry). Because the routes are
static files, the home page and every tool page also work with JavaScript disabled — the tool
degrades to its explanation and a "JavaScript is required to process the file" notice.

## Offline behaviour

Service worker precaches the shell and the home page. Engines are cached after first use, so a
user who has opened "Compress PDF" once can use it offline on the same device afterwards. The UI
states this plainly: "This tool is now available offline."

## Deployment

Static output only. A `_headers` file sets CSP, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: no-referrer`, `Permissions-Policy`, and long-lived caching for hashed assets.
No environment variables are needed at runtime — which is also why there is nothing to leak.

## Accessibility baseline

Semantic landmarks, one `h1` per page, visible focus rings, 44 px touch targets, no colour-only
meaning, progress announced via `aria-live`, drag-and-drop always paired with a "choose files"
button, and keyboard-only operability of the whole file flow.

## Measured and rejected

Three payload ideas sounded like wins and were dropped after measuring. They are written down so
the next agent does not spend a day on them again.

| Idea | What the numbers said | Verdict |
| --- | --- | --- |
| Render the first screen of cards in HTML, defer the rest to `requestIdleCallback` | With the grid removed entirely, style recalc measured the same (973 ms vs 990 ms); no page metric moved | Rejected: it would have cut crawlable tool links for nothing |
| `content-visibility: auto` on the 95 cards | Three Lighthouse runs each way: 100/100/100 with LCP 0.8 s both before and after | Reverted: no measurable gain, and offscreen skipping brings find-in-page and scrollbar quirks |
| Move catalogue-only CSS out of the shared sheet | The class-name count said 55% unused; `scripts/css-needs.mjs` then tested each rule's selector against every page's DOM and found almost none of it is. Only `ui/catalog.css` (`.cat-*`, the tabs and section heads) is absent from all 95 tool pages | Shipped just that file: it moved to `index.astro`, 4 KB off every other page. The rest stays — `progress.css` reads 0% because it only appears mid-run, `preview-formats.css` 4% until a dialog opens, and `tool-list.css`/`dialog.css` draw the palette on every page |

The CDP `Performance.getMetrics` counters (`RecalcStyleDuration`, `LayoutDuration`) are not usable
for this: the same page reports ~1000 ms in one counter or the other at random, and Lighthouse's
`unused-css-rules` returns nothing on this build. Trust Lighthouse's score and the built byte
counts, not those counters.

Before moving a stylesheet between the shell and a page, run `node scripts/css-needs.mjs` against a
served build. It reports, per source file, what share of its rules each kind of page actually
matches — the number that separates a real saving from a class-name coincidence. A rule at 0% may
still be needed: `progress.css` only paints mid-run.

## Testing strategy

- **Unit:** engine functions against fixtures (normal, rotated, non-Latin, encrypted, truncated,
  1-page, 500-page).
- **Property:** redaction output must not contain the redacted string; merge output page count
  equals the sum of inputs.
- **UI gates (Playwright + `@axe-core/playwright`):** axe on every route, viewport matrix,
  target sizes, reduced motion, no off-origin request, and **UI-G9 content-in-HTML** (JavaScript
  disabled). Defined in `09-ui-ux-design-system.md`.
- **Smoke (Playwright):** open each tool, run one fixture, assert a download appears and that
  no request left the origin.
- **Manual, per release:** one real phone, one low-end laptop, Wi-Fi switched off.
