# 02 — Tool catalogue

Every planned phase-1 tool, with its engine, its real limits, and its licence position.
IDs are permanent: they become URLs and must never be renamed.

**Live today:** `qr-code`, `barcode-generator`, `compare-pdf`, `whiteout`, `annotate`, `edit-text`, `pdf-to-longimage`, `html-to-pdf`, `create-pdf`, `pdf-to-markdown`, `pdf-to-word`, `scan-to-pdf`, `pdf-to-html`, `form-builder`, `inspect-pdf`, `images-to-pdf`, `text-to-pdf`, `merge-pdf`, `split-pdf`, `rotate-pdf`, `delete-pages`, `reorder-pages`, `duplicate-pages`, `extract-pages`, `crop-pdf`, `resize-pdf`, `n-up-pdf`, `split-by-bookmarks`, `pdf-to-image`, `page-numbers`, `watermark-pdf`, `flatten-pdf`, `extract-text`, `add-image`, `add-text`, `date-stamp`, `stamp-pdf`, `insert-blank`, `ocr-pdf`, `repair-pdf`, `fill-forms`, `extract-images`, `edit-metadata`, `redact-pdf`, `booklet-pdf`, `attachments`, `bates-numbering`, `sign-pdf`, `compress-image`, `resize-image`, `crop-image`, `rotate-image`, `convert-image`, `favicon-generator`, `convert-media`, `trim-media`, `extract-audio`, `video-to-gif`, `compress-pdf`, `compress-to-size`, `protect-pdf`, `unlock-pdf`, `sanitise-pdf`, `unit-converter`, `date-calculator`, `time-zone`, `loan-calculator`, `bmi-calculator`, `tip-calculator`, `password-generator`, `json-format`, `csv-json`, `writing-check`, `text-transform`, `text-statistics`, `text-diff`, `image-to-text`, `csv-to-xlsx`, `xlsx-to-csv`, `text-to-docx`, `docx-to-text`, `text-to-pptx`, `pptx-to-text`, `code-reader`. 84 tools are live; the rows below that are not
in this list are planned.

Legend for **Reliability**: ●●● exact and predictable · ●● good, with disclosed caveats ·
● best-effort, always warn the user.

## A. Create

| ID | Tool | Engine | Reliability | Limits to state in the UI |
| --- | --- | --- | --- | --- |
| `create-pdf` | Blank page builder — count, A4/Letter, optional Latin title | pdf-lib | ●●● | Up to 500 pages. Full text layout lives in `text-to-pdf`; images and shapes are not placed. |
| `images-to-pdf` | Photos/images → one PDF | pdf-lib | ●●● | Images are re-encoded; very large photos are downscaled with a notice. |
| `text-to-pdf` | Text or simple Markdown → PDF | pdf-lib (Helvetica) | ●●● | Headings, bullets and paragraphs only; no bold/italic, links, tables or images. Latin only. A4, one font family, no custom margins. |
| `scan-to-pdf` | Photos of pages → one cleaned PDF | canvas cleanup + pdf-lib | ●● | Grayscale/contrast/quarter-turn only; **not** perspective correction or deskew. Pages are images, 50 photos / 25 MB caps. |
| `html-to-pdf` | Print a local HTML file to PDF | browser print (sandboxed preview) | ● | Uses the browser's print dialog; headers, footers and backgrounds depend on it. Scripts stripped and blocked. |
| `form-builder` | Create a fillable AcroForm | pdf-lib | ●●● | Up to 20 stacked fields: text, checkboxes, dropdowns. No radios, calculations or XFA. Names must be unique Latin. |

## B. Organise (structure edits — lossless, the most reliable group)

| ID | Tool | Engine | Reliability | Limits |
| --- | --- | --- | --- | --- |
| `merge-pdf` | Combine files, drag to order | pdf-lib | ●●● | Signed files lose their signature. Encrypted inputs need a password. |
| `split-pdf` | Split by ranges (e.g. 1-3, 7, 10-12) | pdf-lib | ●●● | Output is a ZIP when more than one file results. |
| `split-each-page` | One PDF per page | — | — | Folded into `split-pdf` as its one-file-per-page mode; no separate tool. |
| `extract-pages` | Keep only chosen pages | pdf-lib | ●●● | — |
| `delete-pages` | Remove chosen pages | pdf-lib | ●●● | Cannot delete every page (a PDF must have at least one). |
| `reorder-pages` | Drag to reorder / reverse | pdf-lib | ●●● | Thumbnails render lazily; 1000+ page files are slow to preview. |
| `duplicate-pages` | Copy pages within the document | pdf-lib | ●●● | Output capped at 1000 pages. Digital signatures stop being valid. |
| `rotate-pdf` | Rotate all or selected pages | pdf-lib | ●●● | Rotation is metadata; some scanners bake rotation into the image. |
| `insert-blank` | Insert blank pages after any position | pdf-lib | ●●● | Up to 100 blanks per run; each blank copies the neighbouring page's size. |
| `crop-pdf` | Trim margins | pdf-lib | ●●● | Cropping hides, it does not delete content outside the box — say so. |
| `resize-pdf` | Scale pages to A4/Letter/etc. | pdf-lib | ●●● | Scale-to-fit or scale-to-fill (fill may clip edges). |
| `n-up-pdf` | 2, 4, 6 or 9 pages per A4 sheet | pdf-lib | ●● | Odd page counts pad with blanks so every sheet is full. |
| `split-by-bookmarks` | Split at top-level bookmarks into a ZIP | pdf-lib | ●●● | Only top-level outline entries; a flat document produces one file. |
| `booklet-pdf` | Saddle-stitch booklet imposition | pdf-lib | ●● | Print order assumes fold-and-staple; odd page counts get a blank at the end. |

## C. Edit

| ID | Tool | Engine | Reliability | Limits |
| --- | --- | --- | --- | --- |
| `edit-text` | Click a line and retype it | pdf.js overlay + pdf-lib (Helvetica) | ●● | Font matching is approximate — the replacement draws in Helvetica; no reflow: longer text shrinks to fit; the patch shows on non-white backgrounds; scanned pages need OCR first. |
| `add-text` | Stamp a text line in a corner or centre | pdf-lib (Helvetica) | ●●● | Latin characters only; one line per run, black, preset positions; a too-wide line is reported per page. Not removable afterwards. |
| `add-image` | Place an image or logo | pdf-lib | ●●● | PNG/JPEG; other formats are converted first and may lose transparency. |
| `annotate` | Highlight, underline, strikethrough, shapes, freehand, sticky notes | pdf.js overlay + pdf-lib | ●●● | Annotations can be flattened into the page or kept as editable annotations. |
| `whiteout` | Cover an area with white by free-draw | pdf-lib | ●● | Cosmetic only — **not** redaction (content remains selectable and extractable). Every surface says so and points to Redact. |
| `sign-pdf` | Place a signature image or typed name | pdf-lib (Helvetica) | ●●● | **Not** a certified e-signature: proves nothing about identity, detects no tampering. PNG/JPEG at 15–120 mm; Latin typed names. Not removable afterwards. |
| `fill-forms` | Fill AcroForm fields, then flatten | pdf-lib | ●● | XFA forms (some government PDFs) are unsupported and detected explicitly. |
| `date-stamp` | Print a date on chosen pages (3 styles) | pdf-lib (Helvetica) | ●●● | A label from your device's calendar, not a trusted timestamp. Black text, preset corner. Not removable afterwards. |

## D. Convert

| ID | Tool | Engine | Reliability | Limits |
| --- | --- | --- | --- | --- |
| `pdf-to-image` | Pages → JPG/PNG at chosen DPI, zipped | pdf.js | ●●● | A 300 DPI A4 page is ~8 MP; memory grows with DPI × pages. |
| `extract-text` | Extract text, page by page | pdf.js | ●● | Scanned pages have no text layer — offer OCR instead. |
| `pdf-to-markdown` | Text layer → Markdown with guessed headings/bullets | pdf.js heuristics | ●● | Headings guessed from relative font sizes; bullets from leading marks. Tables collapse, images drop, inline styles lost. |
| `pdf-to-html` | Text + images → HTML | pdf.js | ●● | Absolute positioning; not responsive. |
| `pdf-to-word` | Reconstruct a .docx | pdf.js + docx | ● | Body text survives; headings, bold/italic runs and tables only partly. Never present this as a faithful conversion. |
| `pdf-to-longimage` | All pages stacked into one tall PNG/JPEG | pdf.js canvas | ●● | Image only — text stops being selectable. 50 pages, 20,000 px tall, 80 MP caps. |
| `extract-images` | Pull embedded images out | pdf.js / pdf-lib | ●●● | Images are extracted in their stored encoding; some are raw masks. |
| `office-to-pdf` | **Not offered** | — | — | Needs LibreOffice; the browser build is ~150 MB, slow and unreliable. Explain why instead of shipping it. |

## E. Optimise, secure, repair

| ID | Tool | Engine | Reliability | Limits |
| --- | --- | --- | --- | --- |
| `compress-pdf` | Lossless optimise: object streams, recompressed streams | qpdf | ●●● | Images are not resampled, so scans shrink little or not at all; the result can be larger, and then the original is kept. For scans use `compress-to-size`. |
| `compress-image` | Batch resize and re-encode photos or screenshots | Canvas | ●●● | One format, quality and size per batch; ZIP when several succeed. Output size depends on the picture and browser encoder. PNG is lossless and may grow. JPEG drops transparency and metadata; animations keep one frame. 25 MB / 40 MP limits each. |
| `resize-image` | Batch scale by percentage or fit within a box | Canvas | ●●● | One rule per batch; ZIP when several succeed. Fit never enlarges. HEIC input supported via the built-in decoder. PNG stays lossless; JPEG drops transparency; metadata removed. 25 MB / 40 MP limits each. |
| `crop-image` | Crop to a draggable box or exact pixels | Canvas | ●●● | One rectangle only. No rotation or straightening. Box stays inside the frame. HEIC input supported via the built-in decoder. JPEG drops transparency; metadata removed by re-encoding. 25 MB / 40 MP limits. |
| `rotate-image` | Batch quarter turns and horizontal/vertical flips | Canvas | ●●● | One orientation per batch; ZIP when several succeed. 90° steps only, no free angle. No crop after rotation. JPEG drops transparency; metadata removed. 25 MB / 40 MP limits each. |
| `convert-image` | Batch-convert any image it can decode to PNG/JPEG/WebP/BMP/ICO/TIFF | Canvas + local BMP/ICO/TIFF encoders | ●● | One format and quality per batch; ZIP when several succeed. HEIC works via the built-in decoder fallback and baseline TIFF through the local reader. No GIF or AVIF output. ICO is a 16/32/48/256 px PNG icon set; TIFF output is one uncompressed 8-bit RGB image per file. JPEG/BMP/TIFF flatten transparency; metadata removed. 25 MB / 40 MP limits each. |
| `image-watermark` | Visible text mark, one anchor or tiled | Canvas | ●●● | A label, not protection: it can be cropped or painted over. Text only, no logo or rotation. One picture per run. JPEG flattens transparency at quality 92. |
| `image-palette` | Dominant colours as hex, CSS or JSON | Own pixel bucketing | ●●● | Reports colour only, not fonts or layout. Samples one copy no larger than 320 px, so a tiny detail can be missed. 12 colours maximum, merged when near-identical. Transparency is composited onto white. |
| `image-metadata` | Show EXIF/GPS and downloads a copy without it | Own JPEG/PNG segment reader | ●●● | JPEG and PNG only. Removes whole metadata segments, so pixels are untouched; WebP/HEIC/AVIF carry metadata inside the image container and are refused. Common fields only, not every maker note. |
| `favicon-generator` | Multi-size ICO, platform PNGs, maskable icons, manifest and snippet | Canvas + local ICO/ZIP writers | ●● | Fits the source into squares without cropping or background removal. Maskable icons pad to a fixed 80% safe zone. Manifest uses the name and colours you enter. Input depends on browser codecs. 25 MB / 40 MP limits. |

Every image tool decodes through the same module (`src/lib/decode-image.ts`), so the input set is
the same everywhere: PNG, JPEG, WebP, AVIF, GIF and BMP as the browser supports them, HEIC via the
local `heic-decode` fallback, **SVG** sanitised and rasterised at its declared size (longest side
capped at 4096 px, scripts, handlers and remote references removed before it is drawn), and **ICO**
parsed by our own directory reader so the largest stored picture is used rather than whichever one
the browser would have picked. **TIFF** is read by our own baseline decoder (`src/lib/tiff-read.ts`):
8-bit strips, uncompressed, LZW, Deflate or PackBits, with the horizontal predictor. Tiled,
separated-plane, 16-bit and fax (CCITT) TIFFs are refused with a reason instead of being half-decoded
into a wrong picture, which is the failure mode that matters for a scan. Writing is the mirror image:
`src/lib/tiff-write.ts` produces the plainest baseline file there is (one uncompressed 8-bit RGB
strip), and Apple's own decoder reads its colours back. The readers are unit-tested against hand-built
fixtures and against two real files written by Apple's encoder (big-endian, uncompressed and LZW); the
browser gate converts a real SVG (asserting the tracker URL inside it was never requested), a two-size
`.ico` (asserting the 48 px entry won), an LZW TIFF, and a TIFF written by the app itself.
| `compress-to-size` | Hit a target (e.g. 200 KB) | qpdf + pdf.js rasterise + pdf-lib | ● | Tries progressively harder and stops when it fits; if it cannot, it says so. Rasterised stages turn text into images; 100-page and 40 MP caps apply. |
| `protect-pdf` | AES-256 password + permissions | qpdf WASM | ●●● | Passwords are not recoverable. Permissions are advisory — viewers may ignore them. |
| `unlock-pdf` | Remove encryption **with the known password** | qpdf WASM | ●●● | Only the real user password opens a file. Owner-password-only files (restrictions without a password) are refused. |
| `redact-pdf` | Truly remove text/areas | pdf.js + pdf-lib | ● | Rasterises affected pages, so those pages lose selectable text. That is the point. Test asserts the text is gone. |
| `sanitise-pdf` | Strip JavaScript, embedded files, XFA, metadata, attachments | pdf-lib rebuild + annotation strip | ●●● | Reports exactly what was removed. Bookmarks and form fields do not survive; external links kept unless requested. |
| `repair-pdf` | Recover a damaged file | qpdf WASM | ●● | Cannot recover content that is physically missing. |
| `flatten-pdf` | Bake forms and annotations into the page | pdf-lib | ●●● | The result is no longer fillable. |
| `compare-pdf` | Text-level diff of two PDFs | pdf.js + local diff | ●● | Text only; images and layout changes are not compared. 200 pages and ~1000 diff lines per side. |
| `inspect-pdf` | Page count, sizes, fonts, images, encryption, metadata, signatures | pdf-lib + own parser | ●●● | Read-only. Useful as a "before you send this" privacy check. |
| `edit-metadata` | Edit or remove title/author/dates | pdf-lib | ●●● | Existing XMP metadata may need a second pass. |
| `watermark-pdf` | Text or image watermark, tiled or single | pdf-lib | ●●● | Added as a new layer; not removable by this app. |
| `page-numbers` | Numbers, headers, footers | pdf-lib | ●●● | Template-based: `Page {n} of {total}`. |
| `stamp-pdf` | Preset words (DRAFT, PAID, RECEIVED…) or a custom word | pdf-lib (Helvetica) | ●●● | A printed word proves nothing by itself; Latin only; not removable afterwards. |
| `bates-numbering` | Sequential labels on every page | pdf-lib (Helvetica) | ●●● | Latin prefix/suffix only; all pages numbered; a too-wide label is reported per run. Not removable afterwards. |
| `ocr-pdf` | Read scanned pages with self-hosted OCR, download the text as `.txt` | PDF.js + Tesseract.js | ●● | English only; accuracy depends on scan quality. The model loads from this site on first use, not from a third party. It does not add a text layer to the PDF. |
| `attachments` | Embed files inside a PDF, or extract them | pdf-lib | ●●● | Up to 10 files / 25 MB each; extraction stops at 50 files. Attachments are neither hidden nor protected. |


## F. Writing

| ID | Tool | Engine | Reliability | Limits to state in the UI |
| --- | --- | --- | --- | --- |
| `writing-check` | Spelling and copy checks | Hunspell dictionaries + local rules | ●● | No language model, no rewrite or tone advice. Rule list is short (repetition, spacing, sentence case, a few confusions, long sentences). Names and jargon are often flagged; a session-only allow list handles them. Text only; not a PDF reader. |
| `text-transform` | Case, line and literal find/replace edits | Local pure functions | ●●● | Literal replacement only, no regex. Sentence case lowercases acronyms. One-step undo. Plain text only; no formatting preserved. |
| `text-statistics` | Word counts and English readability estimates | Local pure functions | ●● | Flesch formulas are English-only. Syllables are heuristic. Abbreviations can split sentences. Describes difficulty, not quality. |
| `markdown-html` | Markdown → one self-contained HTML file | `marked` (MIT) + local sanitiser | ●●● | GFM only: no footnotes, math or diagrams. Scripts, iframes and handlers are stripped, so interactive HTML does not survive. 2 M characters. |
| `yaml-json` | YAML ↔ JSON | `js-yaml` (MIT) | ●●● | One document per run; `---` streams are refused. Comments and anchors do not survive. No TOML/INI. 4 M characters. |
| `text-encode` | Base64, percent-encoding and HTML escaping, both directions | Local pure functions | ●●● | Text only, not files. Base64 decoding refuses payloads that are not UTF-8. Percent-decoding treats + as a space. 5 M characters. |
| `hash-generator` | SHA-1/256/384/512 of text or a file | WebCrypto | ●●● | Four SHA digests only: no MD5, BLAKE, CRC or HMAC. It never compares a checksum for you. Big files are read into memory whole. |
| `uuid-generator` | Version 4 UUIDs, up to 500 per run | `crypto.getRandomValues` with explicit version and variant bits | ●●● | v4 only; no v1/v5/v7 or nil UUIDs. No validation of pasted identifiers. Nothing is stored. |
| `text-diff` | Compare two text drafts line by line | Local LCS diff | ●●● | Line-level only, no word highlights. Each side capped at 1,000 lines. No three-way or folder comparison. |
| `image-to-text` | Read text from a screenshot or photo | Tesseract.js + Canvas | ●● | English only. Handwriting and stylised fonts often fail. 25 MB / 40 MP limits. Plain text output; no layout, tables or columns. Grayscale/contrast only, no deskew. Check names and numbers by hand. |

## E2. Everyday

| ID | Tool | Engine | Reliability | Limits |
| --- | --- | --- | --- | --- |
| `unit-converter` | Length, weight, volume, area, speed, time, data, temperature | Local factor table | ●●● | A fixed unit set per family. No currencies (rates need a network call). US customary for cups and gallons. |
| `date-calculator` | Days between dates, date shifts | Local calendar arithmetic in UTC | ●●● | Calendar dates only, no times. Weekdays exclude weekends but not public holidays. Month shifts clamp to month end. |
| `time-zone` | Convert a time between zones | Browser `Intl` zone database | ●●● | One moment at a time. A time inside a spring-forward gap resolves to the next valid moment. |
| `loan-calculator` | Monthly payment, interest, yearly balance | Standard amortisation formula | ●●● | Fixed-rate, fully amortising loans. No fees, variable rates, interest-only periods or overpayments. |
| `bmi-calculator` | Body mass index and WHO band | Local arithmetic | ●● | Adults only. Screening tool, not a diagnosis. No body composition. |
| `tip-calculator` | Tip, total and per-person split | Local arithmetic | ●●● | Tip on the amount you enter (tax included or not is your choice). Equal shares only. |
| `json-format` | Format, minify and validate JSON | Local scanner + JSON.parse | ●●● | Strict JSON only (no comments, trailing commas or single quotes). One document per run, repeated keys keep the last value, 5 M characters. |
| `csv-json` | CSV ↔ JSON conversion | Local RFC 4180 reader and writer | ●●● | CSV and JSON only, no .xlsx. Every CSV cell stays a string. Nested objects become compact JSON in one cell. 5 M characters. |
| `zip-files` | Pack files into a .zip, or open one and save its contents | Own ZIP reader/writer (deflate via `CompressionStream`) | ●●● | No encrypted archives. 500 entries, 100 MB per file, 200 MB unpacked in total. Folders are flattened. Files only, not folder trees. |
| `password-generator` | Random passwords | `crypto.getRandomValues` + rejection sampling | ●●● | 8–128 characters, up to 20 at once. No leak check, no storage, no clipboard guarantee. |

## E3. Audio and video

Every tool here loads the same self-hosted ffmpeg.wasm core (~31 MB) on its first run and keeps
it for the tab. One file per run, 100 MB ceiling; the engine runs in its own worker.

| ID | Tool | Engine | Reliability | Limits |
| --- | --- | --- | --- | --- |
| `convert-media` | Audio and video between MP3/WAV/M4A/OGG and MP4/WebM | ffmpeg.wasm | ●● | Proprietary codecs (H.265, AC-3) and DRM files are not supported. One file, 100 MB. Slower than native ffmpeg. |
| `trim-media` | Cut a section out of a clip | ffmpeg.wasm | ●● | Stream copy cuts on the nearest keyframe; re-encoding is exact but slower. Output keeps the input container. |
| `extract-audio` | Video → audio track | ffmpeg.wasm | ●● | No audio track or an unsupported codec is refused with a reason. Lossy unless WAV is chosen. |
| `video-to-gif` | Animated GIF with a two-pass palette | ffmpeg.wasm | ●● | 256 colours, no sound. GIFs get large: shorten the clip and lower the width. |
| `compress-media` | Video to a size or 720p/480p/360p, audio to a bitrate | ffmpeg.wasm (H.264 or VP9 by container) | ●● | Size targets are estimates. One file, 100 MB in and out. DRM files and some H.265 containers fail. No crop, rotate or subtitles. |

## E4. Codes

| ID | Tool | Engine | Reliability | Limits |
| --- | --- | --- | --- | --- |
| `qr-code` | Links, text, Wi-Fi, contacts, email, phone, SMS, location, events | Own encoder: numeric, alphanumeric and byte modes, versions 1–40, ECI UTF-8 | ●●● | QR only (no Data Matrix, PDF417 or Aztec). No short links or scan counts. A logo is only safe while the error-correction level can repair the area it covers. |
| `barcode-generator` | Code 128, Code 39, EAN-13, EAN-8, UPC-A, ITF-14, Codabar | Own encoders with check-digit arithmetic | ●●● | One code at a time. Check digits are calculated or verified, never guessed. Barcodes carry no error correction. |
| `code-reader` | Read a QR code or 1D barcode out of a picture | jsQR + ZXing, both imported on demand | ●● | Still images only: no live camera. One code per picture. Blurred, glossy or steeply angled codes fail. Data Matrix, PDF417 and Aztec are not read. Nothing in the payload is opened or followed. |

All three are verified the hard way: the unit tests decode the encoders' output with jsQR and ZXing,
the browser gate decodes the *downloaded* SVG of a Wi-Fi code and an EAN-13 label, and a separate
gate downloads a QR PNG from the generator and feeds it straight back into the reader.

## E5. Office files

Real OOXML files, read and written here. The ZIP container, the worksheets, the paragraphs and the
slides are all parsed in the tab; nothing is converted by a server and no office suite is required.

| ID | Tool | Engine | Reliability | Limits |
| --- | --- | --- | --- | --- |
| `csv-to-xlsx` | CSV or TSV → one-sheet workbook | Own OOXML writer (`src/lib/xlsx.ts`) | ●●● | One sheet, 20,000 rows, 200 columns. No styling, formulas or dates; numeric-looking cells become numbers. |
| `xlsx-to-csv` | Every worksheet → CSV | Own ZIP reader + worksheet parser | ●• | .xlsx only (not .xls or .ods). Formulas give their cached value; charts, styles and comments are ignored. |
| `text-to-docx` | Text or a Markdown outline → .docx | `docx` (MIT), imported on demand | ●●● | Headings, paragraphs and bullets only. 5,000 paragraphs; no images, tables or fonts. |
| `docx-to-text` | .docx → Markdown or plain text | Own ZIP reader + WordprocessingML parser | ●• | Text and heading levels only; no tables, images, comments or tracked changes. .doc is refused. |
| `text-to-pptx` | Outline → .pptx deck | `pptxgenjs` (MIT), imported on demand | ●● | Title-and-bullets slides in the default template. No images, charts, notes or transitions. |
| `pptx-to-text` | .pptx → every slide's text | Own ZIP reader + PresentationML parser | ●• | Text only, in presentation order. Notes, charts and theme styling are not read. .ppt is refused. |

The readers are proven against files made by real producers — the writers are fed to `docx`,
`pptxgenjs` and SheetJS in the unit tests — and the browser gate downloads a .xlsx, a .docx and a
.pptx and opens each one with an independent reader.

## G. Cross-cutting UI, not tools

- Home page with search, groups, and "most used" ordering driven by real popularity (compress,
  merge, split, PDF↔images first).
- A shared drop zone, file list, progress with real percentages, and a result panel that always
  shows before/after size.
- A per-tool "How this works / What it cannot do" disclosure.
- A privacy proof panel: "You can verify this. Open your browser's Network tab while this runs."

## Count

**Live today:** 95 tools — 51 document tools, 9 image tools, 5 audio & video tools, 13 text &
data tools, 8 everyday utilities, 3 code tools and 6 office file tools. The rows above that are not in the live
list are planned, except `office-to-pdf`, which is deliberately not offered, and
`split-each-page`, which is folded into `split-pdf`.
