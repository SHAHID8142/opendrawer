# 05 — Limitations and the honesty page

This is the copy the site actually shows, matched to what is shipped today. The rule behind it:
**if a tool cannot do something, the site says so before the user tries**, not in a footnote.
Every section below describes a tool that is live.

## The short version (home page footer block)

> **Everything runs on your device.**
> Your file is never uploaded, because there is nowhere to upload it. There is no account, no
> ad, no payment, no limit and no watermark.
>
> **We are honest about what a browser can do.** A few things need a desktop program, and a few
> things are approximate. They are listed below rather than hidden.

---

## Full page: "What this site can and cannot do"

### Compression

Two shipped paths, and they behave differently:

- **Compress PDF** rebuilds the file losslessly (object streams, recompressed streams). Text,
  images and layout are untouched — and because images are not resampled, scans and photo-heavy
  files shrink little or not at all, and may even get slightly larger. When that happens the
  tool keeps your original.
- **Compress to a size** goes further in stages: it rasterises pages at lower detail until the
  file fits your target, and says honestly if it never gets there. A rasterised result loses
  selectable text.

### Editing text in an existing PDF

Click a line and retype it, with these limits stated up front: PDFs store letters at
coordinates, not paragraphs, so there is **no reflow** — longer text shrinks to fit; the
replacement always draws in Helvetica, so font matching is approximate; the patch shows on
non-white backgrounds; and scanned pages are pictures with no text to edit until OCR runs.

### Redaction

The redaction tool **destroys** the content and leaves a black area. That means the affected
pages become images: their text is no longer selectable or searchable. This is deliberate — it
is the only safe way. Sites that draw a black box over text leave the text underneath, and it
copies straight out. Never trust a redaction tool that keeps the text.

### Passwords

- A PDF password is real encryption, and this site cannot open a file without it. **There is no
  password recovery.**
- This site asks for the password that opens the file. Files locked with only an "owner
  password" (restrictions without an open password) are refused, because cracking them is not
  something this site does.
- Permissions ("do not print", "do not copy") are requests that viewers may ignore. They are not
  security, and the protect tool says so.

### Signatures

- The signature tool places an image or a typed name. That looks professional but is **not** a
  certified electronic signature: it proves nothing about identity and does not detect later
  changes. The page says so before you run it, and again beside the result.
- Every shipped tool that modifies a PDF states before you run it: if the file carries a digital
  (certificate) signature, **the change invalidates that signature.**

### Word, Excel and PowerPoint

- **Office → PDF is not offered.** Doing it properly needs a full office suite running on a
  server, which would mean uploading your document — the one thing this site promises never to
  do.
- **PDF → Word** is a reconstruction, and both the page and the result say so: body text
  survives, headings are guessed from font sizes, and bold/italic runs, tables, images, columns
  and page layout do not survive. Scanned pages must go through OCR first.

### Audio and video

- Media tools load a ~31 MB ffmpeg engine from this site on their first run. That is slower than a
  native app and slower than a server, and the page states the size before you start.
- One file per run, 100 MB ceiling. The engine copies the whole file into its own memory, so a
  mid-range phone has less headroom than a desktop.
- Proprietary codecs (H.265/HEVC, AC-3) and DRM-protected files cannot be decoded by the free
  ffmpeg build. The tools say which formats they accept instead of failing silently.
- A GIF has 256 colours and no sound. Trimming with stream copy lands on the nearest keyframe;
  only re-encoding gives an exact cut.

### Images and OCR

- OCR accuracy depends on scan quality, language and layout. Handwriting is poor. English only.
- The OCR model (~15 MB) is fetched from this site itself on first use — never a third party.
  It is not kept between visits; the page stays usable offline after the initial load except
  for a fresh OCR run.
- Very large images are downscaled on phones; the site shows the final resolution.

### Big files on phones

Everything happens in your device's memory, so phones have a real ceiling — roughly a few
hundred megabytes. The rasterising tools carry page and megapixel caps and refuse jobs beyond
them, and every tool keeps your original file untouched if a job fails.

### Accessibility and archival formats

- **PDF/A (long-term archive)** and **PDF/UA (accessibility tagging)** are not offered. Both
  need specialised validators to be correct, and a wrong file is worse than no file.
- If you need those, use a desktop tool that validates its output.

### Privacy, precisely

- No file is uploaded. There is no upload endpoint in the code.
- No account, no cookie, no analytics, no error reporting.
- Only your own UI preferences (preview mode, thumbnail size and similar display settings) are
  stored locally, and never a filename or document content.
- You can verify all of this: open your browser's developer tools, go to the Network tab, and
  process a file. Or switch off your internet after the page loads.
- The source code is public. You do not have to take our word for any of it.

---

## In-tool warning strings (use verbatim)

- Signed file: "Digital signatures stop being valid once the file changes." (each modifying
  tool's limits note carries a variant of this)
- Redaction: "A page with a redaction box loses all of its selectable text, including text
  outside the boxes."
- Compression: "This file cannot be made smaller without losing quality. Keep the original?"
  (compress-pdf keeps the original automatically and says so)
- OCR: scanned pages produce empty or garbled text; the result panel explains this.
- Unlock: "Only a password you already know is used."
- Large file on mobile: caps and refusals name the limit and the way around it
  (split first, lower the DPI, and so on).
