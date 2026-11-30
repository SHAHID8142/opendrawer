# Third-party notices

OpenDrawer is distributed under the GNU Affero General Public License v3.0 or later
(`AGPL-3.0-or-later`). It bundles or loads the following third-party components at runtime.
Each remains under its own licence; the AGPL applies to OpenDrawer's own code.

This file must be updated in the same commit that adds or upgrades a dependency.

## Runtime libraries (shipped)

| Component | Version | Licence | Upstream | Used for |
| --- | --- | --- | --- | --- |
| Astro | 7.x | MIT | https://astro.build | Static site build and shell |
| `@astrojs/react` | 7.x | MIT | https://github.com/withastro/astro | React islands inside Astro |
| React / React DOM | 19.x | MIT | https://react.dev | Tool islands |
| pdf-lib | 1.17.1 | MIT | https://github.com/Hopding/pdf-lib | PDF structure edits, forms, creation |
| PDF.js (`pdfjs-dist`) | 6.x | Apache-2.0 | https://github.com/mozilla/pdf.js | Rendering, text extraction |
| qpdf (WebAssembly build) | 12.2.0 | Apache-2.0 | https://github.com/qpdf/qpdf | Encryption, decryption, repair, lossless optimisation |
| `@neslinesli93/qpdf-wasm` | 0.3.1 | ISC wrapper | https://github.com/neslinesli93/qpdf-wasm | Prebuilt qpdf WASM; loaded on demand by `src/lib/qpdf-worker.ts` |
| Tesseract.js | 7.0.0 | Apache-2.0 | https://github.com/naptha/tesseract.js | OCR worker API, self-hosted under `/ocr/` |
| tesseract.js-core | 6.1.2 | Apache-2.0 | https://github.com/naptha/tesseract.js-core | OCR WebAssembly cores, self-hosted under `/ocr/core/` |
| Tesseract `tessdata` language packs | 4.0.0_best_int (eng) | Apache-2.0 | https://github.com/tesseract-ocr/tessdata_best | English OCR model, self-hosted under `/ocr/lang/` |
| `heic-decode` | 2.1.0 | ISC wrapper | https://github.com/catdad-experiments/heic-decode | HEIC image decoding, loaded on demand by decode-image.ts |
| `docx` | 9.16.2 | MIT | https://github.com/dolanmiu/docx | Builds the .docx for pdf-to-word and text-to-docx; imported on demand |
| `pptxgenjs` | 4.0.1 | MIT | https://github.com/gitbrent/PptxGenJS | Builds the .pptx for text-to-pptx; imported on demand |
| `marked` | 18.3.0 | MIT | https://github.com/markedjs/marked | Renders Markdown in markdown-html; the result is sanitised before use |
| `js-yaml` | 5.5.0 | MIT | https://github.com/nodeca/js-yaml | Parses and writes YAML in yaml-json |
| `jsqr` | 1.4.0 | Apache-2.0 | https://github.com/cozmo/jsQR | Decodes QR codes in code-reader; imported on demand |
| `@zxing/library` | 0.23.0 | Apache-2.0 | https://github.com/zxing-js/library | Decodes the 1D formats in code-reader; imported on demand. Its tables were also the source for the encoders' spec files |
| `@ffmpeg/ffmpeg` | 0.12.15 | MIT | https://github.com/ffmpegwasm/ffmpeg.wasm | Worker API for media conversion; loaded on demand |
| ffmpeg (WebAssembly build, `@ffmpeg/core`) | 0.12.10 | GPL-2.0-or-later | https://github.com/ffmpegwasm/ffmpeg.wasm | The transcoder itself, served from `/ffmpeg/`; single-threaded, unmodified |
| libheif WASM (inside `heic-decode`) | 1.19.x | LGPL-3.0 | https://github.com/strukturag/libheif | HEIF/HEIC WASM decoder shipped prebuilt inside `heic-decode`; used unmodified |

No component is loaded from a CDN; the CSP allows same-origin only.

## Bundled data files (dictionaries)

Served from this origin and fetched only when a language pack is first used. The licence text
for each pack ships beside it in `public/dictionaries/<locale>/LICENSE.txt`.

| Data | Version / date | Licence | Upstream | Used for |
| --- | --- | --- | --- | --- |
| SCOWL / Ispell Hunspell dictionaries (`en-US`, `en-GB`, `en-CA`, `en-AU`) | 2020.12.07 | SCOWL/Ispell permissive terms | http://wordlist.sourceforge.net | English spellchecking |
| `bn_BD` Hunspell dictionary | 2018, Jacob Thomas / Bengal Creative Media LTD | GPL-2.0-or-later | bn_BD Hunspell dictionary (copy shipped with this repository) | Bengali spellchecking |

## Build and test tooling (not shipped to users)

Astro CLI, Vite (via Astro), `@astrojs/check`, TypeScript (Apache-2.0),
`@playwright/test` and `@axe-core/playwright` (Apache-2.0), `xlsx`/SheetJS (Apache-2.0, used only by
the workbook tests), `@types/node` (MIT).
The unit runner is Node's built-in `node --test`; there is no Vitest, ESLint or Prettier.

| Component | Licence | Upstream | Used for |
| --- | --- | --- | --- |
| Agent Skills (Addy Osmani) | MIT | https://github.com/addyosmani/agent-skills | Development workflow only; vendored in `.agents/skills/`, never shipped or imported by the app |
| Impeccable | Apache-2.0 | https://github.com/pbakaus/impeccable | Design craft skill (dev only) |
| Taste Skill (`design-taste-frontend`) | MIT | https://github.com/Leonxlnx/taste-skill | Anti-slop frontend skill (dev only) |
| Hallmark | MIT | https://github.com/Nutlope/hallmark | Anti-slop design skill (dev only) |
| Unslop | CC-BY-4.0 | https://github.com/heydamir/unslop | UI audit/repair skill (dev only); attribution kept in its `SKILL.md` |

## Licence texts to include with a release

1. **AGPL-3.0** — `LICENSE` in this repository (applies to OpenDrawer's own code).
2. **Apache-2.0** — PDF.js and the Tesseract components; include their `NOTICE` texts as published.
3. **MIT / ISC** — Astro, React, pdf-lib, `@neslinesli93/qpdf-wasm`; keep their copyright notices.

## Vendored WASM provenance

No binary is built inside this repository.

| Binary | Source | Provenance |
| --- | --- | --- |
| `qpdf.wasm` | `@neslinesli93/qpdf-wasm` 0.3.1 (npm) | Prebuilt upstream artifact, used unmodified; qpdf 12.2.0, Apache-2.0. Rebuild instructions live in that package's repository. |
| tesseract cores | `tesseract.js-core` (npm) | Prebuilt upstream artifacts, copied to `public/ocr/core` by `scripts/copy-ocr-assets.mjs`. |
| `ffmpeg-core.js` + `ffmpeg-core.wasm` | `@ffmpeg/core` 0.12.10 (npm) | Prebuilt upstream ffmpeg.wasm build, single-threaded, used unmodified; copied to `public/ffmpeg` by `scripts/copy-media-assets.mjs` and never committed. |

## Notes on copyleft

Two copyleft components are served to the browser, and both are compatible with this project's
AGPL licence: the `bn_BD` Hunspell dictionary (GPL-2.0-or-later data) and the ffmpeg WebAssembly
core (GPL-2.0-or-later, used unmodified through its published `@ffmpeg/core` build). AGPL is the
project's deliberate licence choice for its own code (see `LICENSE-NOTICE.md`), and it keeps the
door open for AGPL engines such as Ghostscript in the future; none is shipped today.
