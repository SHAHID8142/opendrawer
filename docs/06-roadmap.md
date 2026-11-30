# 06 — Roadmap

Three waves for the PDF suite, then the wider toolkit. Each wave ships usable, tested,
documented tools — not partial ones. A tool is either live and honest about its limits, or it is
not in the release.

**Shipped (November 2026):** all three waves, the image and text toolkits, the audio and video
tools, the everyday calculators, the PWA shell and the offline page. The catalogue now holds 95
tools in seven categories (documents, images, audio & video, text & data, everyday, codes and
office files). The open work is listed at the end.

## Wave 1 — the daily core (shipped)

`compress-pdf`, `compress-to-size`, `merge-pdf`, `split-pdf` (with its one-file-per-page mode),
`extract-pages`, `pdf-to-image`, `images-to-pdf`, `rotate-pdf`, `reorder-pages`, `delete-pages`,
`duplicate-pages`, `page-numbers`, `watermark-pdf`, `crop-pdf`, `protect-pdf`, `unlock-pdf`,
`inspect-pdf`, `edit-metadata`, `flatten-pdf`, `sanitise-pdf`, `repair-pdf`, plus the extra
Organise tools that followed (`insert-blank`, `n-up-pdf`, `booklet-pdf`, `resize-pdf`,
`split-by-bookmarks`, `attachments`, `bates-numbering`, `stamp-pdf`, `date-stamp`).

**Exit criteria met:** the gates cover a real phone viewport (320/360 px), every output opens in
Chrome and Firefox, and the Playwright suite asserts zero off-origin requests in each flow.

## Wave 2 — the editor (shipped)

`edit-text`, `add-text`, `add-image`, `annotate`, `whiteout`, `sign-pdf`, `fill-forms`,
`redact-pdf`, `compare-pdf`, `create-pdf`, `text-to-pdf`, `form-builder`.

**Exit criteria met:** the redaction test proves the removed string cannot be found in the output;
the coordinate transform has rotation-independent unit tests (`tests/unit/rotated-placement.test.ts`)
and no mark is misplaced on a rotated page.

## Wave 3 — the heavy engines (shipped)

`ocr-pdf`, `extract-text`, `pdf-to-markdown`, `pdf-to-html`, `pdf-to-word`, `pdf-to-longimage`,
`extract-images`, `scan-to-pdf`, `html-to-pdf`.

**Exit criteria met:** OCR runs with a wall-clock budget and reports it; the Word export is
labelled a reconstruction on its page and in its result note, and lists what does not survive.

## Phase 2 — beyond documents (shipped)

- **Images:** `compress-image`, `resize-image`, `crop-image`, `rotate-image`, `convert-image`
  (with HEIC input through a local decoder), `favicon-generator`.
- **Audio and video:** `convert-media`, `trim-media`, `extract-audio`, `video-to-gif`, all on one
  self-hosted ffmpeg.wasm core that loads only on first use.
- **Text and data:** `writing-check`, `text-transform`, `text-statistics`, `text-diff`,
  `image-to-text`, `json-format`, `csv-json`.
- **Everyday:** `unit-converter`, `date-calculator`, `time-zone`, `loan-calculator`,
  `bmi-calculator`, `tip-calculator`, `password-generator`, `qr-code`.

Currency conversion is deliberately excluded: rates change daily and would need a third-party
request, which this project never makes.

## Phase 3 — reach and polish (partly shipped)

- [x] Web manifest and an offline fallback page served by `public/sw.js`.
- [x] Self-hosting guide (see the README) and a per-build `SITE_URL`.
- [x] A per-page CSP whose script hashes Astro generates at build time.
- [x] Splash-free accessibility gates: axe on every route, target size, reflow, reduced motion.
- [x] Language scaffolding and two translated landing pages: `src/lib/i18n.ts` holds the copy,
      `/es/` and `/ar/` are real pages (Arabic sets `dir="rtl"`), every page carries `hreflang`
      alternates and a footer language switcher, and the chrome — nav, footer, skip link, search
      label — follows the locale.
- [ ] Translating the 86 tool pages, their limit notes, the FAQ blocks and the privacy page. Left
      open on purpose: those strings carry safety claims, and machine-written ones would break the
      rule that every tool states its real limits. Needs a reviewing speaker per language, then
      the remaining four languages (Hindi, Bengali, Indonesian, French).
- [ ] A screen-reader pass with a practitioner, not only automated checks (needs a person, not
      code — every automated check we can run is already in the gates).
- [x] A regex tester (matches, groups, replacement preview) and a palette extractor that reads the
dominant colours of a picture.
- [x] Image watermarking, Markdown → HTML (`marked`, sanitised locally) and YAML ↔ JSON (`js-yaml`).
- [x] A ZIP tool: deflate packing through `CompressionStream`, directory-first opening, per-entry
      CRC checks, and refusals for traversal names, entry-count bombs and oversized payloads.
- [x] Developer text utilities: Base64/percent/HTML encoding both ways, the four SHA digests of text
      or a file, and batch v4 UUIDs.
- [x] Photo metadata: EXIF and GPS shown in a table, and a copy saved without it, losslessly.
- [x] compress-media: a target size or height for video, a bitrate for audio, with the encoder chosen
      from the container (H.264 in MP4, VP9 in WebM).
- [x] A code reader: QR through jsQR and the 1D formats through ZXing, both imported on demand,
      proven by feeding the generator's own downloaded PNG back into it.
- [x] SVG, ICO and TIFF input for the image tools: one shared decoder, an SVG sanitiser, an ICO
      directory reader that takes the largest entry, and a baseline TIFF reader (LZW, Deflate,
      PackBits, predictor 2) that refuses tiled and fax-compressed files with a reason.

## Deliberately deferred, possibly forever

PDF/A, PDF/UA remediation, certified e-signatures, Office→PDF (LibreOffice WASM), cloud storage,
accounts, sharing, and batch server-style processing (thousands of files in one tab — saying so is
better than pretending).

## How progress is judged

Not by tool count. By: does a real person finish their task on a phone, and does the browser stay
silent while they do it.
