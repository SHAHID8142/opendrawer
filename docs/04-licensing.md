# 04 — Licensing and dependencies

## Project licence

`AGPL-3.0-or-later`. See `LICENSE-NOTICE.md` for the reasoning and the obligations to satisfy
before release. Note that every dependency shipped today carries a permissive licence (MIT,
ISC, Apache-2.0, BSD-style); AGPL is the project's deliberate choice for its own code, made to
keep copyleft engines possible later, not because a shipped component forces it.

## Runtime dependency table (shipped)

Add a row **in the same commit** as the dependency. "Status" must be one of: approved /
needs-verification / rejected.

| Library | Used for | Licence | Status | Notes |
| --- | --- | --- | --- | --- |
| Astro | static build and shell | MIT | approved | 7.x; Vite comes with it |
| `@astrojs/react` | React islands | MIT | approved | 7.x |
| React / React DOM | tool islands | MIT | approved | 19.x |
| pdf-lib | structure edits, forms, creation | MIT | approved | 1.17.1; maintenance has slowed, so keep it behind each tool's engine module to allow replacement |
| PDF.js (`pdfjs-dist`) | rendering, text extraction | Apache-2.0 | approved | 6.x; Mozilla; loaded via route-level `import()` |
| `@neslinesli93/qpdf-wasm` | qpdf 12.2.0 in WebAssembly | ISC wrapper / Apache-2.0 qpdf | approved | 0.3.1; 1.3 MB WASM loaded on demand by `src/lib/qpdf-worker.ts` |
| Tesseract.js | OCR worker API | Apache-2.0 | approved | 7.0.0; worker, cores and English data are self-hosted from `/ocr/` |
| `heic-decode` | HEIC image decoding (lazy fallback in decode-image.ts) | ISC wrapper / LGPL-3.0 libheif WASM | approved | 2.1.0; loaded on demand only when a HEIC file needs decoding; libheif WASM provenance in the table below |
| `docx` | building the .docx for pdf-to-word and text-to-docx | MIT | approved | 9.16.2; imported on demand inside each tool's engine, never at module top level |
| `pptxgenjs` | building the .pptx for text-to-pptx | MIT | approved | 4.0.1; imported on demand only when someone makes slides |
| `marked` | rendering Markdown in markdown-html | MIT | approved | 18.3.0; the output is sanitised locally before it is shown or downloaded |
| `js-yaml` | parsing and emitting YAML in yaml-json | MIT | approved | 5.5.0; the safe schema only, so no custom types are constructed |
| `jsqr` | decoding QR codes in code-reader | Apache-2.0 | approved | 1.4.0; imported on demand, so a visitor who never scans downloads nothing |
| `@zxing/library` | decoding the 1D formats in code-reader | Apache-2.0 | approved | 0.23.0; same on-demand import; the encoders' spec tables were extracted from it at development time |
| `@ffmpeg/ffmpeg` | media conversion worker API | MIT | approved | 0.12.15; the worker and core load only when a media tool runs |
| `@ffmpeg/core` | ffmpeg in WebAssembly (single-threaded) | GPL-2.0-or-later | approved | 0.12.10; ~31 MB WASM copied to `/ffmpeg/` by `scripts/copy-media-assets.mjs`. GPLv2-or-later is compatible with AGPL-3.0 distribution, and ffmpeg is served unmodified |
| tesseract.js-core | OCR WebAssembly | Apache-2.0 | approved | three LSTM cores copied by `scripts/copy-ocr-assets.mjs` |
| `@tesseract.js-data/eng` | English traineddata | MIT package / Apache-2.0 data | approved | 4.0.0_best_int, served from this site; no CDN |
| SCOWL / Ispell Hunspell dictionaries (en-US, en-GB, en-CA, en-AU) | English spellchecking | SCOWL/Ispell permissive terms | approved | 2020.12.07 build; licence text ships in `public/dictionaries/<locale>/LICENSE.txt` |
| `bn_BD` Hunspell dictionary | Bengali spellchecking | GPL-2.0-or-later | approved | Copyright 2018 Jacob Thomas, Bengal Creative Media LTD; GPLv2-or-later is compatible with AGPL-3.0 |

## Build and test tooling (dev only)

| Library | Licence | Notes |
| --- | --- | --- |
| `@astrojs/check` + TypeScript | MIT / Apache-2.0 | `astro check` typecheck |
| `@playwright/test` + `@axe-core/playwright` | Apache-2.0 | UI gates, including the no-off-origin assertion |
| `xlsx` (SheetJS) | Apache-2.0 | Independent workbook reader/writer used by `tests/unit/xlsx.test.ts`, `office-engines.test.ts` and the browser gate to prove our OOXML is real. Never shipped |
| `@types/node` | MIT | Node types for scripts and the unit runner |
| Lucide (`lucide-static` v1.81.0+) | ISC | Path markup vendored by hand into `src/lib/glyph-paths.ts`; zero runtime dependency or CDN request |
| Material Symbols (`@material-symbols/svg-300`) | Apache-2.0 | Backup icon set on git tag `backup/google-material-icons`; path strings only, zero runtime dependency |

## Planned dependencies (researched, not shipped)

None of these appear in `package.json`; the rows record licence research only.

| Library | Intended for | Licence | Status | Notes |
| --- | --- | --- | --- | --- |
| jsPDF | text/Markdown → PDF | MIT | needs-verification | Superseded in plan by pdf-lib unless text layout proves necessary |
| pdfmake | alternative layout engine | MIT | needs-verification | Only if a future `text-to-pdf` proves too limited |
| Ghostscript (WASM build) | strong compression, image downsampling | **AGPL-3.0** | needs-verification | ~18 MB; would require recording exact build and flags. Not shipped; `compress-to-size` covers compression today |
| Mammoth.js | DOCX → HTML | BSD-2-Clause | needs-verification | Fidelity is basic |
| Noto Sans family | embedded fonts for non-Latin text | SIL OFL 1.1 | needs-verification | Subset aggressively; include the OFL notice |
| libheif WASM | HEIC decode inside `heic-decode` | LGPL-3.0 | needs-verification | Ships prebuilt inside the package; provenance pending until the WASM build recipe is confirmed upstream |
| i18next | translations (phase 3) | MIT | needs-verification | — |
| `vite-plugin-pwa` / Workbox | offline shell | MIT | needs-verification | A service worker is a product decision; not shipped |

## Explicitly rejected

| Option | Why not |
| --- | --- |
| MuPDF / `mupdf.js` | AGPL — allowed in principle, but adds a second heavy engine for capability pdf-lib + qpdf already cover. Revisit only if PDF.js rendering proves insufficient. |
| LibreOffice WASM | ~150 MB, 10–15 s start-up, unstable; would break the "fast on a phone" principle |
| Any commercial PDF SDK (Apryse, Nutrient, PSPDFKit) | Conflicts with free/open-source goals |
| Any "source-available, non-commercial" licence | Incompatible with AGPL distribution |
| Server-side rendering services (HTML→PDF APIs) | Sends user content to a third party |
| Google Analytics, Plausible, Sentry, any telemetry | Violates the promise; also makes the privacy claim unverifiable |
| CDN-hosted scripts/fonts | Extra network requests; CSP is `'self'` only |

## If you want an MIT subset

Every runtime dependency shipped today carries a permissive licence (MIT, ISC, Apache-2.0) apart
from two copyleft components, both compatible with this project's AGPL: the `bn_BD` spellcheck
dictionary (GPL-2.0-or-later, served data) and `@ffmpeg/core` (GPL-2.0-or-later, served WASM). A
fully MIT-licensed fork would need to drop both and relicence OpenDrawer's own code — the choice
of AGPL for this project is recorded in `LICENSE-NOTICE.md`.

## Attribution requirements to honour in the UI

- PDF.js: Apache-2.0 — include its NOTICE text in `THIRD-PARTY-NOTICES.md`.
- Tesseract traineddata and cores: Apache-2.0 — keep the licence file alongside the packs.
- Hunspell dictionaries: licence text ships in `public/dictionaries/<locale>/LICENSE.txt`.
- Astro, React, pdf-lib, qpdf wrapper: MIT/ISC — keep their copyright notices in the notices file.

## Contributor terms

`git commit -s` (Developer Certificate of Origin 1.1). No copyright assignment. Contributors
retain their copyright and license their contribution under AGPL-3.0-or-later.
