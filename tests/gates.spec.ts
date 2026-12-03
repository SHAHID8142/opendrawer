import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import jsQR from 'jsqr';
import { BinaryBitmap, BarcodeFormat as ZxFormat, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from '@zxing/library';
import { tools } from '../src/lib/tools';
import { readDocx } from '../src/lib/docx-text.ts';
import { readPptx } from '../src/lib/pptx-text.ts';
import * as XLSX from 'xlsx';
import { unzip } from '../src/lib/zip-archive.ts';
import { decodeTiff } from '../src/lib/tiff-read.ts';
import { writeZip } from '../src/lib/zip-write.ts';

const ROUTES = ['/', '/privacy', '/es', '/ar', ...tools.map((tool) => `/tools/${tool.id}`)];

/** A two-entry .ico: a 16 px and a 48 px plain 32-bit bitmap, so a wrong pick is visible. */
function makeIco(): Buffer {
  const dib = (size: number, rgb: [number, number, number]) => {
    const bytes = Buffer.alloc(40 + size * size * 4);
    bytes.writeUInt32LE(40, 0);
    bytes.writeInt32LE(size, 4);
    bytes.writeInt32LE(size * 2, 8);
    bytes.writeUInt16LE(1, 12);
    bytes.writeUInt16LE(32, 14);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const at = 40 + ((size - 1 - y) * size + x) * 4;
        bytes[at] = rgb[2];
        bytes[at + 1] = rgb[1];
        bytes[at + 2] = rgb[0];
        bytes[at + 3] = 255;
      }
    }
    return bytes;
  };
  const entries = [
    { size: 16, data: dib(16, [255, 0, 0]) },
    { size: 48, data: dib(48, [0, 128, 255]) },
  ];
  const header = Buffer.alloc(6 + entries.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = header.length;
  entries.forEach((entry, index) => {
    const base = 6 + index * 16;
    header[base] = entry.size;
    header[base + 1] = entry.size;
    header.writeUInt16LE(32, base + 6);
    header.writeUInt32LE(entry.data.length, base + 8);
    header.writeUInt32LE(offset, base + 12);
    offset += entry.data.length;
  });
  return Buffer.concat([header, ...entries.map((entry) => entry.data)]);
}

/** Width and height out of a PNG's IHDR chunk. */
function pngSize(bytes: Buffer): { width: number; height: number } {
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** A tiny JPEG carrying an EXIF block with a camera name and a GPS pointer. */
function jpegWithExif(): Buffer {
  // IFD0: two entries (38 bytes in total), the "Acme" string at 38, the GPS IFD at 44.
  const tiff = [
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08,
    0x00, 0x02,
    0x01, 0x0f, 0x00, 0x02, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x26,
    0x88, 0x25, 0x00, 0x04, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x2c,
    0x00, 0x00, 0x00, 0x00,
    0x41, 0x63, 0x6d, 0x65, 0x00, 0x00,
    0x00, 0x01,
    0x00, 0x01, 0x00, 0x02, 0x00, 0x00, 0x00, 0x02, 0x4e, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
  ];
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const length = payload.length + 2;
  return Buffer.from([
    0xff, 0xd8,
    0xff, 0xe1, (length >> 8) & 0xff, length & 0xff, ...payload,
    0xff, 0xda, 0x00, 0x04, 0x11, 0x22, 0x33, 0xff, 0xd9,
  ]);
}

async function createPdf(
  pageCount: number,
  options: { title?: string; author?: string; labelPrefix?: string } = {},
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  if (options.title) pdf.setTitle(options.title);
  if (options.author) pdf.setAuthor(options.author);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const prefix = options.labelPrefix ?? 'Page';
  for (let index = 1; index <= pageCount; index += 1) {
    const page = pdf.addPage([595.28, 841.89]);
    page.drawText(`${prefix} ${index}`, { x: 72, y: 700, size: 18, font });
  }
  return Buffer.from(await pdf.save());
}

/** A 0.5 s 440 Hz WAV built in the test, so no media fixture binary is committed. */
function makeWav(): Buffer {
  const rate = 8000;
  const samples = Math.floor(rate / 2);
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let index = 0; index < samples; index += 1) {
    buffer.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * index) / rate) * 12000), 44 + index * 2);
  }
  return buffer;
}

function crc32(buffer: Buffer): number {  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const kind = Buffer.from(type, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([kind, data])));
  return Buffer.concat([length, kind, data, crc]);
}

/** A 200×200 PNG that is pure red on the left half and pure blue on the right. */
function makeTwoTonePng(): Buffer {
  const width = 200;
  const height = 200;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const rows = Array.from({ length: height }, () => {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x += 1) {
      const red = x < width / 2;
      row[1 + x * 3] = red ? 0xff : 0x00;
      row[2 + x * 3] = 0x00;
      row[3 + x * 3] = red ? 0x00 : 0xff;
    }
    return row;
  });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** A real 200×200 solid-colour PNG, for the image-extraction flow. */
function makePng(size: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, 0xc0)]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}


async function makeBookmarkedPdf(pages: number, marks: { title: string; page: number }[]) {
  const pdf = await PDFDocument.create();
  for (let index = 0; index < pages; index += 1) {
    const page = pdf.addPage([300, 400]);
    page.drawText(`Page ${index + 1}`, { x: 30, y: 360, size: 12 });
  }
  const context = pdf.context;
  const pageRefs = pdf.getPages().map((page) => page.ref);
  const outlinesRef = context.nextRef();
  const itemRefs = marks.map(() => context.nextRef());
  marks.forEach((mark, index) => {
    const dict = context.obj({
      Title: PDFString.of(mark.title),
      Parent: outlinesRef,
      Dest: context.obj([pageRefs[mark.page - 1]!, PDFName.of('Fit')]),
    });
    if (index + 1 < marks.length) dict.set(PDFName.of('Next'), itemRefs[index + 1]!);
    context.assign(itemRefs[index]!, dict);
  });
  context.assign(
    outlinesRef,
    context.obj({
      Type: 'Outlines',
      First: itemRefs[0]!,
      Last: itemRefs[itemRefs.length - 1]!,
      Count: marks.length,
    }),
  );
  pdf.catalog.set(PDFName.of('Outlines'), outlinesRef);
  return Buffer.from(await pdf.save());
}

async function assertNoHorizontalOverflow(page: Page, context: string): Promise<void> {
  const overflow = await page.evaluate(() => {
    const element = document.documentElement;
    return element.scrollWidth - element.clientWidth;
  });
  expect(overflow, `horizontal overflow on ${context}`).toBeLessThanOrEqual(1);
}

async function assertTargetsAtLeast44(page: Page, context: string): Promise<void> {
  const targets = page.locator('button, [role="button"], a.btn, summary');
  const count = await targets.count();
  expect(count, `no interactive targets on ${context}`).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    const target = targets.nth(index);
    if (!(await target.isVisible())) continue;
    const box = await target.boundingBox();
    expect(box, `target ${index} on ${context} has no box`).not.toBeNull();
    if (box) {
      expect(box.height, `target ${index} height on ${context}`).toBeGreaterThanOrEqual(44);
      expect(box.width, `target ${index} width on ${context}`).toBeGreaterThanOrEqual(44);
    }
  }
}

test.describe('UI-G9 content in HTML', () => {
  test('tool page is readable with JavaScript disabled', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/tools/inspect-pdf');

    await expect(page.getByRole('heading', { level: 1, name: 'Inspect a PDF' })).toBeVisible();
    await expect(page.getByText('What this tool cannot do')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Home' })).toBeVisible();

    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description?.length ?? 0).toBeGreaterThan(60);

    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toContain('/tools/inspect-pdf');

    await context.close();
  });

  test('searches the catalogue in two steps, so the first keystroke never waits', async ({ page }) => {
    // Hold the blurbs back, so the order is proven rather than hoped for.
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/tool-keywords.json', async (route) => {
      await held;
      await route.continue();
    });

    await page.goto('/');
    await expect(page.locator('[data-tool-item]').first()).toBeVisible();
    // No search text rides in the HTML: the cards carry only their id, and the index is fetched.
    expect(await page.locator('[data-search]').count()).toBe(0);

    // The small index lands on its own, so a name query answers while the blurbs are still held.
    await page.fill('#tool-filter', 'merge');
    await expect(page.locator('[data-tool-item]:not([hidden]) a')).toHaveCount(1);
    await page.fill('#tool-filter', 'powerpoint');
    await expect(page.locator('[data-tool-item]:not([hidden])')).toHaveCount(0);

    // Once the blurbs arrive the filter widens without the visitor doing anything.
    release();
    await expect(page.locator('[data-tool-item]:not([hidden]) a')).toHaveCount(2, { timeout: 15_000 });
    const ids = await page
      .locator('[data-tool-item]:not([hidden]) a')
      .evaluateAll((links) => links.map((link) => (link as HTMLElement).dataset.tool ?? '').sort());
    expect(ids).toEqual(['pptx-to-text', 'text-to-pptx']);
    await expect(page.locator('#tool-filter-count')).toContainText('Showing 2 matching tools of 95');

    await page.fill('#tool-filter', '');
    await expect(page.locator('[data-tool-item]:not([hidden])')).toHaveCount(95);
  });

  test('home page lists the live tool without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: /Inspect PDF/ })).toBeVisible();
    await context.close();
  });
});

test.describe('UI-G3 accessibility', () => {
  for (const route of ROUTES) {
    test(`no serious axe violations on ${route}`, async ({ page }) => {
      await page.goto(route);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const serious = results.violations.filter(
        (violation) => violation.impact === 'serious' || violation.impact === 'critical',
      );
      expect(
        serious.map((violation) => `${violation.id}: ${violation.help}`),
        'serious or critical accessibility violations',
      ).toEqual([]);
    });
  }
});

test.describe('UI-G4 reflow', () => {
  for (const width of [320, 360, 768, 1280]) {
    test(`no horizontal scroll at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      for (const route of ROUTES) {
        await page.goto(route);
        await assertNoHorizontalOverflow(page, `${route} at ${width}px`);
      }
    });
  }

  test('no horizontal scroll at 320px after rendering results in both tools', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });

    await page.goto('/tools/inspect-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const inspectBytes = await createPdf(2, { title: 'Reflow check', author: 'QA' });
    await page.locator('#inspect-file').setInputFiles({
      name: 'quarterly-financial-audit-statement-with-a-very-long-filename-2026.pdf',
      mimeType: 'application/pdf',
      buffer: inspectBytes,
    });
    await expect(page.getByRole('status')).toContainText('Report ready', { timeout: 20_000 });
    await assertNoHorizontalOverflow(page, 'inspect-pdf result at 320px');

    await page.goto('/tools/pdf-to-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.selectOption('#render-format', 'jpeg');
    await page.selectOption('#render-dpi', '72');
    await page.locator('#render-file').setInputFiles({
      name: 'two-pages.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(2),
    });
    await expect(page.getByRole('status')).toContainText('2 pages rendered', { timeout: 60_000 });
    await assertNoHorizontalOverflow(page, 'pdf-to-image result at 320px');
  });
});

test.describe('UI-G5 target size', () => {
  test('every button, button-like link, and summary is at least 44px across states', async ({ page }) => {
    await page.goto('/');
    await assertTargetsAtLeast44(page, '/ idle');

    await page.goto('/tools/inspect-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await assertTargetsAtLeast44(page, 'inspect-pdf idle');

    await page.locator('#inspect-file').setInputFiles({
      name: 'targets.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(1, { title: 'Targets' }),
    });
    await expect(page.getByRole('status')).toContainText('Report ready', { timeout: 20_000 });
    await assertTargetsAtLeast44(page, 'inspect-pdf report');

    await page.goto('/tools/pdf-to-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await assertTargetsAtLeast44(page, 'pdf-to-image idle');

    await page.selectOption('#render-format', 'jpeg');
    await page.selectOption('#render-dpi', '72');
    await page.locator('#render-file').setInputFiles({
      name: 'six-pages.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(6),
    });
    await expect(page.getByRole('status')).toContainText('6 pages rendered', { timeout: 60_000 });
    await assertTargetsAtLeast44(page, 'pdf-to-image multi-page result');
  });
});

test.describe('UI-G7 reduced motion', () => {
  test('transitions collapse when motion is reduced', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/tools/inspect-pdf');
    const duration = await page.locator('.drop').evaluate((element) => {
      return getComputedStyle(element).transitionDuration;
    });
    expect(duration).toContain('0');
  });
});

test.describe('UI-G8 and the file flow', () => {
  test('FileDrop exposes a single Tab stop and hides the native file input', async ({ page }) => {
    await page.goto('/tools/inspect-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    const inputAttrs = await page.locator('#inspect-file').evaluate((el: HTMLInputElement) => ({
      tabIndex: el.tabIndex,
      ariaHidden: el.getAttribute('aria-hidden'),
    }));
    expect(inputAttrs.tabIndex).toBe(-1);
    expect(inputAttrs.ariaHidden).toBe('true');

    const chooseBtn = page.getByRole('button', { name: 'Choose a PDF' });
    await chooseBtn.focus();
    await expect(chooseBtn).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#inspect-file')).not.toBeFocused();
  });

  test('inspects a fixture, clears cleanly, and reports malformed input', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/tools/inspect-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    await page.locator('#inspect-file').setInputFiles({
      name: 'fixture.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(1, { title: 'Gate fixture', author: 'Gate', labelPrefix: 'fixture page' }),
    });

    await expect(page.getByRole('status')).toContainText('Report ready', { timeout: 20_000 });
    await expect(page.getByText('Gate fixture')).toBeVisible();
    await expect(page.getByText('A4')).toBeVisible();

    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page.locator('.drop')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('No file yet.');

    await page.locator('#inspect-file').setInputFiles({
      name: 'broken.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('not a pdf document'),
    });
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('does not start with a PDF header');

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
  });

  test('renders two pages to a ZIP, previews image, and supports Render again', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/tools/pdf-to-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.selectOption('#render-format', 'jpeg');
    await page.selectOption('#render-dpi', '72');

    await page.locator('#render-file').setInputFiles({
      name: 'two-pages.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(2),
    });

    await expect(page.getByRole('status')).toContainText('2 pages rendered', { timeout: 60_000 });
    await expect(page.getByText('two-pages-page-001.jpg', { exact: true })).toBeVisible();

    const previewImg = page.locator('.preview-frame img');
    await expect(previewImg).toBeVisible();
    expect(await previewImg.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the ZIP' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('two-pages-images.zip');

    await page.selectOption('#render-format', 'png');
    await page.fill('#render-range', '1');
    await page.getByRole('button', { name: 'Render again' }).click();
    await expect(page.locator('.drop-bar')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('1 page rendered', { timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Download the PNG' })).toBeVisible();

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
  });

  test('builds one PDF from two images without leaving the origin', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/tools/images-to-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64',
    );
    await page.locator('#images-input').setInputFiles([
      { name: 'one.png', mimeType: 'image/png', buffer: png },
      { name: 'two.png', mimeType: 'image/png', buffer: png },
    ]);
    await expect(page.getByRole('status')).toContainText('2 images ready');

    await page.getByRole('button', { name: 'Create the PDF' }).click();
    await expect(page.getByRole('status')).toContainText('PDF ready with 2 pages', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('one-and-more.pdf');

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
  });

  test('merges two PDFs in order without leaving the origin', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/tools/merge-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#merge-input').setInputFiles([
      { name: 'first.pdf', mimeType: 'application/pdf', buffer: await createPdf(2) },
      { name: 'second.pdf', mimeType: 'application/pdf', buffer: await createPdf(1) },
    ]);
    await expect(page.getByRole('status')).toContainText('2 PDFs ready');

    await page.getByRole('button', { name: 'Merge the PDFs' }).click();
    await expect(page.getByRole('status')).toContainText('Merged 2 PDFs into 3 pages', {
      timeout: 30_000,
    });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the merged PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('first-merged.pdf');

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
  });

  test('splits a PDF by ranges into a ZIP without leaving the origin', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/tools/split-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#split-input').setInputFiles({
      name: 'report.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(4),
    });
    await expect(page.getByRole('status')).toContainText('4 pages ready');

    await page.fill('#split-range', '1-2,4');
    await page.getByRole('button', { name: 'Split the PDF' }).click();
    await expect(page.getByRole('status')).toContainText('Split into 2 files', { timeout: 30_000 });
    await expect(page.getByText('report-pages-1-2.pdf')).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the ZIP' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('report-split.zip');

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
  });

  test('rotates selected pages and downloads the result', async ({ page }) => {
    await page.goto('/tools/rotate-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#rotate-input').setInputFiles({
      name: 'upright.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(3),
    });
    await expect(page.getByRole('status')).toContainText('3 pages ready');

    await page.fill('#rotate-range', '1-2');
    await page.getByRole('button', { name: 'Rotate the pages' }).click();
    await expect(page.getByRole('status')).toContainText('Rotated 2 pages', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('upright-rotated.pdf');
  });

  test('deletes chosen pages and downloads a shorter PDF', async ({ page }) => {
    await page.goto('/tools/delete-pages');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#delete-input').setInputFiles({
      name: 'keep.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(4),
    });
    await expect(page.getByRole('status')).toContainText('4 pages ready');

    await page.fill('#delete-range', '2,4');
    await page.getByRole('button', { name: 'Remove the pages' }).click();
    await expect(page.getByRole('status')).toContainText('Removed 2 pages. 2 remain.', {
      timeout: 30_000,
    });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('keep-pages-removed.pdf');
  });

  test('reverses page order and downloads the reordered PDF', async ({ page }) => {
    await page.goto('/tools/reorder-pages');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#reorder-input').setInputFiles({
      name: 'order.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(3),
    });
    await expect(page.getByRole('status')).toContainText('3 pages ready');

    await page.getByRole('button', { name: 'Reverse order' }).click();
    await page.getByRole('button', { name: 'Save the new order' }).click();
    await expect(page.getByRole('status')).toContainText('3 pages reordered', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('order-reordered.pdf');
  });

  test('extracts chosen pages into a new PDF', async ({ page }) => {
    await page.goto('/tools/extract-pages');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#extract-input').setInputFiles({
      name: 'bundle.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(5),
    });
    await expect(page.getByRole('status')).toContainText('5 pages ready');

    await page.fill('#extract-range', '2,4');
    await expect(page.locator('#extract-range-help')).toContainText('Keeping 2 of 5 pages');
    await page.getByRole('button', { name: 'Extract the pages' }).click();
    await expect(page.getByRole('status')).toContainText('Extracted 2 pages', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('bundle-pages.pdf');
  });

  test('adds page numbers and downloads the numbered PDF', async ({ page }) => {
    await page.goto('/tools/page-numbers');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#numbers-input').setInputFiles({
      name: 'draft.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(3),
    });
    await expect(page.getByRole('status')).toContainText('3 pages ready');

    await page.selectOption('#numbers-position', 'bottom-right');
    await page.selectOption('#numbers-format', 'page-of-total');
    await page.getByRole('button', { name: 'Add page numbers' }).click();
    await expect(page.getByRole('status')).toContainText('Numbered 3 pages', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('draft-numbered.pdf');
  });

  test('watermarks every page and downloads the stamped PDF', async ({ page }) => {
    await page.goto('/tools/watermark-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#watermark-input').setInputFiles({
      name: 'notes.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(2),
    });
    await expect(page.getByRole('status')).toContainText('2 pages ready');

    await page.fill('#watermark-text', 'CONFIDENTIAL');
    await page.getByRole('button', { name: 'Add the watermark' }).click();
    await expect(page.getByRole('status')).toContainText('Watermarked 2 pages', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('notes-watermarked.pdf');
  });

  test('crops selected pages and downloads the cropped PDF', async ({ page }) => {
    await page.goto('/tools/crop-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#crop-input').setInputFiles({
      name: 'wide.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(3),
    });
    await expect(page.getByRole('status')).toContainText('3 pages ready');

    await page.fill('#crop-range', '1-2');
    await page.getByRole('button', { name: 'Crop the pages' }).click();
    await expect(page.getByRole('status')).toContainText('Cropped 2 pages', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('wide-cropped.pdf');
  });

  test('flattens a form and downloads a PDF without fields', async ({ page }) => {
    const pdf = await PDFDocument.create();
    const formPage = pdf.addPage([595.28, 841.89]);
    const field = pdf.getForm().createTextField('full_name');
    field.setText('Ada Lovelace');
    field.addToPage(formPage, { x: 72, y: 700, width: 240, height: 24 });
    const formBytes = Buffer.from(await pdf.save());

    await page.goto('/tools/flatten-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#flatten-input').setInputFiles({
      name: 'form.pdf',
      mimeType: 'application/pdf',
      buffer: formBytes,
    });
    await expect(page.getByRole('status')).toContainText('1 pages ready');

    await page.getByRole('button', { name: 'Flatten the form' }).click();
    await expect(page.getByRole('status')).toContainText('Flattened 1 form field', {
      timeout: 30_000,
    });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('form-flattened.pdf');
  });

  test('extracts text from every page and downloads a .txt file', async ({ page }) => {
    await page.goto('/tools/extract-text');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#extract-input').setInputFiles({
      name: 'notes.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(2),
    });
    await page.getByRole('button', { name: 'Extract the text' }).click();
    await expect(page.getByRole('status')).toContainText('Read 2 pages', { timeout: 30_000 });

    const preview = page.locator('#extracted-text');
    await expect(preview).toHaveValue(/--- Page 1 ---/);
    await expect(preview).toHaveValue(/Page 2/);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the text file' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('notes.txt');
  });

  test('converts the text layer to a .docx and results in a download', async ({ page }) => {
    await page.goto('/tools/pdf-to-word');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#word-input').setInputFiles({
      name: 'report.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(2, { labelPrefix: 'Paragraph' }),
    });
    await page.getByRole('button', { name: 'Convert to .docx' }).click();
    await expect(page.getByRole('status')).toContainText('Converted 2 pages', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the .docx' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('report.docx');
  });

  test('adds an image to the chosen pages and downloads the PDF', async ({ page }) => {
    const dot = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );

    await page.goto('/tools/add-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#image-pdf-input').setInputFiles({
      name: 'report.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(1),
    });
    await expect(page.getByRole('status')).toContainText('Now choose a PNG or JPEG image');
    await page.locator('#image-file-input').setInputFiles({
      name: 'dot.png',
      mimeType: 'image/png',
      buffer: dot,
    });

    await page.selectOption('#image-placement', 'top-left');
    await page.getByRole('button', { name: 'Add the image' }).click();
    await expect(page.getByRole('status')).toContainText('Added the image to 1 page', {
      timeout: 30_000,
    });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('report-with-image.pdf');
  });

  test('resizes pages to US Letter and downloads the rebuilt PDF', async ({ page }) => {
    await page.goto('/tools/resize-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#resize-input').setInputFiles({
      name: 'mixed.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(2),
    });
    await expect(page.getByRole('status')).toContainText('2 pages ready');
    await page.selectOption('#resize-paper', 'letter');
    await page.getByRole('button', { name: 'Resize the pages' }).click();
    await expect(page.getByRole('status')).toContainText('Resized 2 pages', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('mixed-letter.pdf');
    const bytes = readFileSync((await saved.path())!);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(2);
    expect(Math.abs(pdf.getPage(0).getWidth() - 612)).toBeLessThan(0.01);
    expect(Math.abs(pdf.getPage(0).getHeight() - 792)).toBeLessThan(0.01);
  });

  test('converts several images at once into a ZIP', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/tools/convert-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const images = await page.evaluate(() => {
      return ['One', 'Two'].map((label, index) => {
        const canvas = document.createElement('canvas');
        canvas.width = 120;
        canvas.height = 80;
        const context = canvas.getContext('2d');
        if (context === null) throw new Error('The test canvas had no 2D context.');
        context.fillStyle = index === 0 ? '#c93914' : '#16653c';
        context.fillRect(0, 0, 120, 80);
        context.fillStyle = '#ffffff';
        context.font = '24px Arial';
        context.fillText(label, 22, 48);
        return canvas.toDataURL('image/png').split(',')[1] ?? '';
      });
    });
    await page.locator('#convert-input').setInputFiles([
      { name: 'one.png', mimeType: 'image/png', buffer: Buffer.from(images[0] ?? '', 'base64') },
      { name: 'two.png', mimeType: 'image/png', buffer: Buffer.from(images[1] ?? '', 'base64') },
    ]);
    await page.selectOption('#convert-format', 'webp');
    await page.getByRole('button', { name: 'Convert the images' }).click();
    await expect(page.getByRole('status')).toContainText('2 of 2 converted.', { timeout: 60_000 });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download all as .zip' }).click();
    const saved = await download;
    const zip = readFileSync((await saved.path())!);
    expect(zip.subarray(0, 2).toString()).toBe('PK');
    expect(zip.includes(Buffer.from('one-converted.webp'))).toBe(true);
    expect(zip.includes(Buffer.from('two-converted.webp'))).toBe(true);
    expect(saved.suggestedFilename()).toBe('converted-images.zip');
  });

  test('builds a favicon package with icons, manifest and snippet', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/tools/favicon-generator');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const base64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 384;
      const context = canvas.getContext('2d');
      if (!context) return '';
      context.fillStyle = '#c93914';
      context.fillRect(0, 0, 512, 384);
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(256, 192, 120, 0, Math.PI * 2);
      context.fill();
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    });
    await page.locator('#favicon-input').setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(base64, 'base64'),
    });
    await page.fill('#favicon-name', 'My Site');
    await page.fill('#favicon-short', 'MS');
    await page.fill('#favicon-theme', 'navy');
    await page.getByRole('button', { name: 'Generate favicons' }).click();
    await expect(page.getByRole('status')).toContainText('Built 10 files.', { timeout: 60_000 });
    await expect(page.getByText('/site.webmanifest', { exact: false })).toBeVisible();
    await expect(page.getByText('favicon.ico', { exact: true })).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the .zip' }).click();
    const saved = await download;
    const zip = readFileSync((await saved.path())!);
    expect(zip.subarray(0, 2).toString()).toBe('PK');
    for (const name of ['favicon.ico', 'apple-touch-icon.png', 'android-chrome-512x512.png', 'android-chrome-maskable-512x512.png', 'site.webmanifest', 'html-snippet.txt', 'My Site', 'navy']) {
      expect(zip.includes(Buffer.from(name))).toBe(true);
    }
    expect(saved.suggestedFilename()).toBe('favicon-package.zip');
  });

  test('rotates several images into a ZIP', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/tools/rotate-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const images = await page.evaluate(() => ['One', 'Two'].map((label, index) => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 200;
      const context = canvas.getContext('2d');
      if (context === null) throw new Error('The test canvas had no 2D context.');
      context.fillStyle = index === 0 ? '#c93914' : '#16653c';
      context.fillRect(0, 0, 320, 200);
      context.fillStyle = '#ffffff';
      context.font = '28px Arial';
      context.fillText(label, 24, 110);
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    }));
    await page.locator('#rotate-input').setInputFiles([
      { name: 'one.png', mimeType: 'image/png', buffer: Buffer.from(images[0] ?? '', 'base64') },
      { name: 'two.png', mimeType: 'image/png', buffer: Buffer.from(images[1] ?? '', 'base64') },
    ]);
    await page.getByRole('button', { name: 'Rotate right' }).click();
    await page.getByRole('button', { name: 'Rotate the images' }).click();
    await expect(page.getByRole('status')).toContainText('2 of 2 transformed.', { timeout: 60_000 });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download all as .zip' }).click();
    const saved = await download;
    const zip = readFileSync((await saved.path())!);
    expect(zip.subarray(0, 2).toString()).toBe('PK');
    expect(zip.includes(Buffer.from('one-rotated.png'))).toBe(true);
    expect(zip.includes(Buffer.from('two-rotated.png'))).toBe(true);
    expect(saved.suggestedFilename()).toBe('rotated-images.zip');
  });

  test('converts a transparent PNG to JPEG without changing dimensions', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/tools/convert-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const base64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 300;
      canvas.height = 200;
      const context = canvas.getContext('2d');
      if (!context) return '';
      context.fillStyle = '#c93914';
      context.fillRect(150, 0, 150, 200);
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    });
    await page.locator('#convert-input').setInputFiles({
      name: 'alpha.png',
      mimeType: 'image/png',
      buffer: Buffer.from(base64, 'base64'),
    });
    await page.selectOption('#convert-format', 'jpeg');
    await page.getByRole('button', { name: 'Convert the image' }).click();
    await expect(page.getByRole('status')).toContainText('1 of 1 converted.', { timeout: 30_000 });
    await expect(page.getByText('300 × 200')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const saved = await download;
    const bytes = readFileSync((await saved.path())!);
    expect(bytes.subarray(0, 3).toString('hex')).toBe('ffd8ff');
    expect(saved.suggestedFilename()).toBe('alpha-converted.jpg');

    await page.selectOption('#convert-format', 'bmp');
    await page.getByRole('button', { name: 'Convert the image' }).click();
    await expect(page.getByRole('status')).toContainText('1 of 1 converted.', { timeout: 30_000 });
    const bmpDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const bmpSaved = await bmpDownload;
    const bmp = readFileSync((await bmpSaved.path())!);
    expect(bmp.subarray(0, 2).toString()).toBe('BM');
    expect(bmp.readUInt32LE(18)).toBe(300);
    expect(bmp.readUInt32LE(22)).toBe(200);
    expect(bmpSaved.suggestedFilename()).toBe('alpha-converted.bmp');

    await page.selectOption('#convert-format', 'ico');
    await page.getByRole('button', { name: 'Convert the image' }).click();
    await expect(page.getByRole('status')).toContainText('1 of 1 converted.', { timeout: 30_000 });
    const icoDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const icoSaved = await icoDownload;
    const ico = readFileSync((await icoSaved.path())!);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(4);
    expect([ico[6], ico[22], ico[38], ico[54]]).toEqual([16, 32, 48, 0]);
    for (let index = 0; index < 4; index += 1) {
      const offset = ico.readUInt32LE(6 + index * 16 + 12);
      expect(ico.subarray(offset, offset + 4).toString('hex')).toBe('89504e47');
    }
    expect(icoSaved.suggestedFilename()).toBe('alpha-converted.ico');
  });

  test('rotates an image by a quarter turn and downloads a valid PNG', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/tools/rotate-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const base64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 300;
      const context = canvas.getContext('2d');
      if (!context) return '';
      context.fillStyle = '#3d6b8a';
      context.fillRect(0, 0, 400, 300);
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    });
    await page.locator('#rotate-input').setInputFiles({
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(base64, 'base64'),
    });
    await page.getByRole('button', { name: 'Rotate right' }).click();
    await expect(page.getByText('90° clockwise. Applied to every selected image.')).toBeVisible();
    await page.getByRole('button', { name: 'Rotate the images' }).click();
    await expect(page.getByRole('status')).toContainText('1 of 1 transformed.', { timeout: 30_000 });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const saved = await download;
    const bytes = readFileSync((await saved.path())!);
    expect(bytes.subarray(1, 4).toString()).toBe('PNG');
    expect(bytes.readUInt32BE(16)).toBe(300);
    expect(bytes.readUInt32BE(20)).toBe(400);
    expect(saved.suggestedFilename()).toBe('wide-rotated.png');
  });

  test('crops an image to exact pixels and downloads a valid PNG', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/tools/crop-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const base64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 700;
      const context = canvas.getContext('2d');
      if (!context) return '';
      context.fillStyle = '#c93914';
      context.fillRect(0, 0, 500, 350);
      context.fillStyle = '#16653c';
      context.fillRect(500, 350, 500, 350);
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    });
    await page.locator('#crop-input').setInputFiles({
      name: 'quadrants.png',
      mimeType: 'image/png',
      buffer: Buffer.from(base64, 'base64'),
    });
    await page.fill('#crop-x', '100');
    await page.fill('#crop-y', '100');
    await page.fill('#crop-width', '400');
    await page.fill('#crop-height', '300');
    await page.getByRole('button', { name: 'Crop the image' }).click();
    await expect(page.getByRole('status')).toContainText('Cropped to 400 × 300.', { timeout: 30_000 });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the cropped image' }).click();
    const saved = await download;
    const bytes = readFileSync((await saved.path())!);
    expect(bytes.subarray(1, 4).toString()).toBe('PNG');
    expect(bytes.readUInt32BE(16)).toBe(400);
    expect(bytes.readUInt32BE(20)).toBe(300);
    expect(saved.suggestedFilename()).toBe('quadrants-cropped.png');
  });

  test('re-encodes an image and reports the real size change', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/tools/compress-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const base64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 900;
      const context = canvas.getContext('2d');
      if (!context) return '';
      const image = context.createImageData(canvas.width, canvas.height);
      for (let index = 0; index < image.data.length; index += 4) {
        image.data[index] = Math.random() * 255;
        image.data[index + 1] = Math.random() * 255;
        image.data[index + 2] = Math.random() * 255;
        image.data[index + 3] = 255;
      }
      context.putImageData(image, 0, 0);
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    });
    const source = Buffer.from(base64, 'base64');
    await page.locator('#compress-input').setInputFiles({
      name: 'noise.png',
      mimeType: 'image/png',
      buffer: source,
    });
    await page.selectOption('#compress-format', 'jpeg');
    await page.selectOption('#compress-edge', '0');
    await page.getByRole('button', { name: 'Compress the images' }).click();
    await expect(page.getByRole('status')).toContainText('1 of 1 compressed.', { timeout: 60_000 });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const saved = await download;
    const bytes = readFileSync((await saved.path())!);
    expect(bytes.subarray(0, 3).toString('hex')).toBe('ffd8ff');
    expect(bytes.length).toBeLessThan(source.length);
    expect(saved.suggestedFilename()).toBe('noise-compressed.jpg');
  });

  test('compresses several images into a ZIP', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/tools/compress-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const images = await page.evaluate(() =>
      ['one', 'two'].map(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 400;
        const context = canvas.getContext('2d');
        if (!context) return '';
        const image = context.createImageData(600, 400);
        for (let index = 0; index < image.data.length; index += 4) {
          image.data[index] = Math.random() * 255;
          image.data[index + 1] = Math.random() * 255;
          image.data[index + 2] = Math.random() * 255;
          image.data[index + 3] = 255;
        }
        context.putImageData(image, 0, 0);
        return canvas.toDataURL('image/png').split(',')[1] ?? '';
      }),
    );
    await page.locator('#compress-input').setInputFiles([
      { name: 'first.png', mimeType: 'image/png', buffer: Buffer.from(images[0] ?? '', 'base64') },
      { name: 'second.png', mimeType: 'image/png', buffer: Buffer.from(images[1] ?? '', 'base64') },
    ]);
    await page.selectOption('#compress-format', 'jpeg');
    await page.selectOption('#compress-edge', '0');
    await page.getByRole('button', { name: 'Compress the images' }).click();
    await expect(page.getByRole('status')).toContainText('2 of 2 compressed.', { timeout: 60_000 });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download all as .zip' }).click();
    const saved = await download;
    const zip = readFileSync((await saved.path())!);
    expect(zip.subarray(0, 2).toString()).toBe('PK');
    expect(zip.includes(Buffer.from('first-compressed.jpg'))).toBe(true);
    expect(zip.includes(Buffer.from('second-compressed.jpg'))).toBe(true);
    expect(saved.suggestedFilename()).toBe('compressed-images.zip');
  });

  test('reads text from an image with the local OCR engine', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/tools/image-to-text');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const base64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 220;
      const context = canvas.getContext('2d');
      if (!context) return '';
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#000000';
      context.font = '600 56px Arial, sans-serif';
      context.fillText('Hello receipt 42', 28, 130);
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    });
    await page.locator('#image-input').setInputFiles({
      name: 'receipt.png',
      mimeType: 'image/png',
      buffer: Buffer.from(base64, 'base64'),
    });
    await page.getByLabel('Grayscale').check();
    await page.getByLabel('Boost contrast').check();
    await page.getByRole('button', { name: 'Read the image' }).click();
    await expect(page.locator('#ocr-text')).toContainText('Hello', { timeout: 90_000 });
    await expect(page.locator('#ocr-text')).toContainText('42');
  });

  test('compares two drafts and marks added and removed lines', async ({ page }) => {
    await page.goto('/tools/text-diff');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#diff-left', 'a\nb\nc');
    await page.fill('#diff-right', 'a\nx\nc');
    await page.getByRole('button', { name: 'Compare texts' }).click();
    await expect(page.getByRole('status')).toContainText('1 added, 1 removed, 2 unchanged.');
    await expect(page.locator('.diff-row--added')).toHaveCount(1);
    await expect(page.locator('.diff-row--removed')).toHaveCount(1);
    await expect(page.locator('.diff-row--added .diff-text')).toHaveText('x');
    await expect(page.locator('.diff-row--removed .diff-text')).toHaveText('b');
  });

  test('formats JSON, reports a broken line and converts a table', async ({ page }) => {
    await page.goto('/tools/json-format');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#json-input', '{"b":1,"a":2}');
    await page.getByRole('button', { name: 'Format JSON' }).click();
    await expect(page.locator('#json-output')).toHaveValue('{\n  "b": 1,\n  "a": 2\n}');
    await expect(page.getByRole('status')).toContainText('2 keys, depth 1');

    await page.fill('#json-input', '{\n  "a": }');
    await page.getByRole('button', { name: 'Format JSON' }).click();
    await expect(page.getByRole('status')).toContainText('not formatted');
    await expect(page.locator('.note--danger')).toContainText('line 2');

    await page.goto('/tools/csv-json');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#csv-input', 'name,qty\nBolt,4');
    await page.getByRole('button', { name: 'Convert to JSON' }).click();
    await expect(page.locator('#csv-output')).toHaveValue(/"name": "Bolt"/);
    await expect(page.getByRole('status')).toContainText('1 rows and 2 columns');
  });

  test('converts units, splits a bill and counts days', async ({ page }) => {
    await page.goto('/tools/unit-converter');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#unit-amount', '1');
    await expect(page.locator('#unit-result')).toContainText('3.280839895');
    await page.selectOption('#unit-group', 'temperature');
    await page.fill('#unit-amount', '100');
    await page.selectOption('#unit-from', 'c');
    await page.selectOption('#unit-to', 'f');
    await expect(page.locator('#unit-result')).toContainText('212');

    await page.goto('/tools/tip-calculator');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#tip-bill', '60');
    await page.fill('#tip-percent', '15');
    await page.fill('#tip-people', '2');
    await expect(page.locator('#tip-per-person')).toContainText('$34.50');

    await page.goto('/tools/date-calculator');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#date-start', '2024-01-01');
    await page.fill('#date-end', '2024-01-31');
    await expect(page.locator('#date-days')).toContainText('30');
  });

  test('makes passwords and a QR code without leaving the origin', async ({ page, context }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/tools/password-generator');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.getByRole('button', { name: 'Make passwords' }).click();
    await expect(page.locator('.password-value')).toHaveCount(3);
    const first = await page.locator('.password-value').first().innerText();
    expect(first).toHaveLength(20);

    await page.goto('/tools/qr-code');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    // The code is drawn as you type: the default payload is already a link.
    await expect(page.getByRole('status')).toContainText('Version ');
    await expect(page.locator('.qr-preview canvas')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download PNG' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('qr-url.png');

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
    void context;
  });

  test('watermarks a picture and keeps its resolution', async ({ page }) => {
    await page.goto('/tools/image-watermark');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const original = makePng(200);
    await page.locator('#watermark-file').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: original });
    await expect(page.getByText('200×200')).toBeVisible();
    await page.fill('#watermark-text', 'DRAFT');
    await expect(page.locator('.qr-preview canvas')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download the watermarked picture' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('photo-watermarked.png');
    const saved = await readFile(await download.path());
    expect(pngSize(saved)).toEqual({ width: 200, height: 200 });
    // The mark adds pixels, so the file cannot be byte-identical to the flat source.
    expect(saved.equals(original)).toBe(false);
    expect(saved.length).not.toBe(original.length);
  });

  test('converts Markdown to a self-contained HTML file without scripts', async ({ page }) => {
    await page.goto('/tools/markdown-html');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#markdown-input', '# Notes\n\nA **bold** line with a [link](https://example.org).\n\n<script>alert(1)</script>\n');
    await expect(page.getByRole('status')).toContainText('words converted');
    await expect(page.locator('iframe.markdown-preview')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download .html' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('Document.html');
    const html = await readFile(await download.path(), 'utf8');
    expect(html).toContain('<h1');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).not.toContain('<script');
    // Self-contained: no stylesheet, font or script from another origin.
    expect(html).not.toMatch(/<(link|script)[^>]+https?:/i);
  });

  test('converts YAML to JSON and names the line when it is broken', async ({ page }) => {
    await page.goto('/tools/yaml-json');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#yaml-input', 'service: api\nreplicas: 3\nhosts:\n  - a.example.org\n');
    const output = page.locator('#yaml-output');
    await expect(output).toHaveValue(/"service": "api"/);
    await expect(output).toHaveValue(/"replicas": 3/);
    await expect(page.getByRole('status')).toContainText('values across');

    await page.fill('#yaml-input', 'a: 1\nb: [1, 2\nc: 3\n');
    await expect(page.locator('.note--danger')).toContainText('line');
  });

  test('packs files into a zip and opens one with a traversal name safely', async ({ page }) => {
    await page.goto('/tools/zip-files');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    await page.locator('#zip-files-input').setInputFiles([
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('first file') },
      { name: 'data.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') },
    ]);
    await page.fill('#zip-files-name', 'bundle');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Make the .zip' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('bundle.zip');
    await expect(page.getByRole('status')).toContainText('2 entries packed');

    // A real unzip reads what the page produced.
    const archive = new Uint8Array(await readFile(await download.path()));
    const entries = await unzip(archive);
    expect(entries.map((entry) => entry.name).sort()).toEqual(['data.csv', 'notes.txt']);
    expect(new TextDecoder().decode(entries.find((entry) => entry.name === 'notes.txt')?.bytes)).toBe('first file');

    // Now open an archive that tries to escape its folder, and take the file out.
    const hostile = await writeZip([
      { name: '../../etc/passwd', bytes: new TextEncoder().encode('root:x:0:0') },
      { name: 'docs/report.txt', bytes: new TextEncoder().encode('quarterly') },
    ]);
    await page.getByRole('button', { name: 'Open an archive' }).click();
    await page.locator('#zip-open-input').setInputFiles({ name: 'odd.zip', mimeType: 'application/zip', buffer: Buffer.from(hostile) });
    await expect(page.getByRole('status')).toContainText('2 files');
    await expect(page.getByText('(stored as ../../etc/passwd)')).toBeVisible();

    const [saved] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('listitem').filter({ hasText: 'report.txt' }).getByRole('button', { name: 'Save this file' }).click(),
    ]);
    expect(saved.suggestedFilename()).toBe('report.txt');
    expect(await readFile(await saved.path(), 'utf8')).toBe('quarterly');
  });

  test('reads the dominant colours out of a picture', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-write']);
    await page.goto('/tools/image-palette');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    // Two hand-built halves: red on the left, blue on the right.
    await page.locator('#palette-file').setInputFiles({ name: 'split.png', mimeType: 'image/png', buffer: makeTwoTonePng() });

    await expect(page.locator('.palette-swatch')).toHaveCount(2);
    const swatches = await page.locator('.palette-swatch').evaluateAll((nodes) =>
      nodes.map((node) => ({
        bg: getComputedStyle(node).getPropertyValue('--swatch-bg').trim(),
        ink: getComputedStyle(node).getPropertyValue('--swatch-ink').trim(),
      })),
    );
    expect(swatches.map((swatch) => swatch.bg).sort()).toEqual(['#0000ff', '#ff0000']);
    // White ink on dark swatches, black ink on light ones.
    for (const swatch of swatches) expect(['#000000', '#ffffff']).toContain(swatch.ink);

    await page.getByRole('button', { name: 'Copy hex list' }).click();
    await expect(page.locator('#palette-notice')).toContainText('Copied the hex list');
  });

  test('tests a regular expression and previews the replacement', async ({ page }) => {
    await page.goto('/tools/regex-tester');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    await page.fill('#regex-pattern', '(\\d{4})-(\\d{2})-(\\d{2})');
    await page.waitForTimeout(100);
    // The sample text carries two dates on two lines.
    await expect(page.locator('#regex-status')).toContainText('2 matches');
    await expect(page.locator('tbody tr')).toHaveCount(2);

    await page.getByRole('tab', { name: 'Replace' }).click();
    await page.fill('#regex-replacement', '$3/$2/$1');
    await expect(page.locator('#regex-replaced')).toHaveValue(/11\/05\/2024/);

    // A broken pattern explains itself instead of failing silently.
    await page.fill('#regex-pattern', '(unclosed');
    await expect(page.locator('.note--danger')).toContainText('group');
  });

  test('compresses an audio file and hands back an MP3', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/tools/compress-media');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#compress-media-file').setInputFiles({ name: 'tone.wav', mimeType: 'audio/wav', buffer: makeWav() });

    await expect(page.getByText('audio only')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Ready: tone.wav');
    // Audio input offers bitrates, not heights.
    await expect(page.locator('#compress-media-target')).toContainText('96 kbps');
    await page.selectOption('#compress-media-target', '96k');
    await page.getByRole('button', { name: 'Compress' }).click();

    // The ~31 MB encoder is fetched on this first run, so the wait is generous on purpose.
    await expect(page.getByRole('status')).toContainText('Done:', { timeout: 200_000 });
    // The h2 carries the id; the summary line is its sibling inside the same section.
    await expect(page.locator('section[aria-labelledby="compress-media-result"]')).toContainText('Audio at about 96 kbps');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download tone-compressed/ }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('tone-compressed.mp3');
    const saved = await readFile(await download.path());
    // An MP3 starts with an ID3 tag, or straight with a frame sync (0xFF 0xE_).
    const isMp3 = saved.subarray(0, 3).toString('latin1') === 'ID3' || (saved[0] === 0xff && ((saved[1] ?? 0) & 0xe0) === 0xe0);
    expect(isMp3, `expected an MP3, got ${[...saved.subarray(0, 4)].join(',')}`).toBe(true);
  });

  test('converts audio with the self-hosted ffmpeg engine', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/tools/convert-media');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#media-file').setInputFiles({
      name: 'tone.wav',
      mimeType: 'audio/wav',
      buffer: makeWav(),
    });
    await page.getByRole('button', { name: 'Convert to MP3' }).click();
    await expect(page.locator('#media-result-heading')).toBeVisible({ timeout: 200_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download/ }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('tone.mp3');
    await expect(page.getByRole('status')).toContainText('Finished: tone.mp3');
  });

  test('makes a Wi-Fi QR code whose downloaded SVG still decodes', async ({ page }) => {
    await page.goto('/tools/qr-code');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.getByRole('button', { name: 'Wi-Fi' }).click();
    await page.fill('#qr-ssid', 'Cafe Guest');
    await page.fill('#qr-password', 'espresso123');
    await expect(page.getByRole('status')).toContainText('byte mode');

    const [svgDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download SVG' }).click(),
    ]);
    const svgText = await readFile(await svgDownload.path(), 'utf8');

    // Rebuild the matrix from the downloaded SVG, then let a real decoder read it.
    const margin = 4;
    const rects = [...svgText.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="1" height="1"\/>/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    const side = Number(/viewBox="0 0 (\d+)/.exec(svgText)?.[1] ?? 0) - margin * 2;
    const scale = 6;
    const width = (side + margin * 2) * scale;
    const data = new Uint8ClampedArray(width * width * 4).fill(255);
    for (const [x, y] of rects) {
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const px = (x + margin) * scale + dx;
          const py = (y + margin) * scale + dy;
          const index = (py * width + px) * 4;
          data[index] = 0;
          data[index + 1] = 0;
          data[index + 2] = 0;
        }
      }
    }
    const decoded = jsQR(data, width, width);
    expect(decoded?.data).toBe('WIFI:T:WPA;S:Cafe Guest;P:espresso123;;');
  });

  test('makes an EAN-13 barcode whose downloaded SVG still decodes', async ({ page }) => {
    await page.goto('/tools/barcode-generator');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.selectOption('#barcode-format', 'ean13');
    await page.fill('#barcode-value', '590123412345');
    await expect(page.getByRole('status')).toContainText('check digit was calculated');

    const [svgDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download SVG' }).click(),
    ]);
    const svgText = await readFile(await svgDownload.path(), 'utf8');
    const rects = [...svgText.matchAll(/<rect x="([\d.]+)" y="12" width="([\d.]+)" height="90"\/>/g)].map((m) => ({
      x: Number(m[1]),
      width: Number(m[2]),
    }));
    const scale = 3;
    const width = Math.round(Number(/width="(\d+)" height/.exec(svgText)?.[1] ?? 0) * scale);
    const height = 90 * scale;
    const data = new Uint8ClampedArray(width * height).fill(255);
    for (const bar of rects) {
      for (let x = 0; x < bar.width * scale; x += 1) {
        for (let y = 0; y < height; y += 1) data[y * width + Math.round(bar.x * scale) + x] = 0;
      }
    }
    const source = new RGBLuminanceSource(data, width, height);
    const hints = new Map<number, unknown>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [ZxFormat.EAN_13]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    const result = new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(source)), hints);
    expect(result.getText()).toBe('5901234123457');
  });

  test('reads a real LZW TIFF that no browser can open', async ({ page }) => {
    await page.goto('/tools/convert-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const tiff = await readFile('tests/fixtures/plain-lzw.tiff');
    await page.locator('#convert-input').setInputFiles({ name: 'scan.tiff', mimeType: 'image/tiff', buffer: tiff });
    // BMP output keeps the pixels uncompressed, so the decoded colour can be checked by eye
    // without a PNG decoder in the test.
    await page.selectOption('#convert-format', 'bmp');
    await page.getByRole('button', { name: 'Convert the images' }).click();
    await expect(page.locator('#convert-heading')).toBeVisible();
    await expect(page.getByText('16 × 16')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download' }).first().click(),
    ]);
    const bmp = await readFile(await download.path());
    expect(bmp.readInt32LE(18)).toBe(16);
    expect(bmp.readInt32LE(22)).toBe(16);
    // The fixture is a flat (200, 30, 60) rectangle, stored BGR.
    expect(bmp.includes(Buffer.from([60, 30, 200]))).toBe(true);
  });

  test('shows a photo\'s EXIF data and saves a stripped copy', async ({ page }) => {
    const original = jpegWithExif();
    await page.goto('/tools/image-metadata');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#metadata-file').setInputFiles({ name: 'holiday.jpg', mimeType: 'image/jpeg', buffer: original });

    await expect(page.getByRole('status')).toContainText('metadata entries found');
    await expect(page.getByRole('cell', { name: 'Acme' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'This photo carries a location' })).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download without the metadata' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('holiday-clean.jpg');
    const saved = await readFile(await download.path());
    expect(saved.length).toBeLessThan(original.length);
    // The EXIF segment is gone and the scan bytes are untouched.
    expect(saved.includes(Buffer.from('Acme'))).toBe(false);
    expect([...saved.subarray(saved.length - 5)]).toEqual([0x11, 0x22, 0x33, 0xff, 0xd9]);
  });

  test('hashes text and makes identifiers without leaving the origin', async ({ page }) => {
    await page.goto('/tools/hash-generator');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#hash-input', 'abc');
    await expect(page.getByRole('status')).toContainText('four digests below');
    await expect(page.getByText('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')).toBeVisible();
    await expect(page.getByText('a9993e364706816aba3e25717850c26c9cd0d89d')).toBeVisible();

    await page.goto('/tools/uuid-generator');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#uuid-count', '12');
    await page.getByRole('button', { name: 'Generate' }).click();
    await expect(page.getByRole('status')).toContainText('12 version 4 UUIDs generated');
    const values = (await page.locator('#uuid-output').inputValue()).split('\n');
    expect(values).toHaveLength(12);
    for (const value of values) expect(value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Set(values).size).toBe(12);
  });

  test('converts text to Base64, a URL value and escaped HTML both ways', async ({ page }) => {
    await page.goto('/tools/text-encode');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    await page.fill('#encode-input', 'Grüße, world');
    await expect(page.locator('#encode-output')).toHaveValue('R3LDvMOfZSwgd29ybGQ=');
    await expect(page.getByRole('status')).toContainText('Converted 12 characters.');

    // Feeding the result back decodes it, because valid Base64 is detected rather than guessed.
    await page.getByRole('button', { name: 'Swap' }).click();
    await expect(page.locator('#encode-input')).toHaveValue('R3LDvMOfZSwgd29ybGQ=');
    await expect(page.locator('#encode-output')).toHaveValue('Grüße, world');

    await page.getByRole('button', { name: 'URL / percent' }).click();
    await page.fill('#encode-input', 'a b&c');
    await expect(page.locator('#encode-output')).toHaveValue('a%20b%26c');

    await page.getByRole('button', { name: 'HTML escape' }).click();
    await page.fill('#encode-input', '<b>bold & bright</b>');
    await expect(page.locator('#encode-output')).toHaveValue('&lt;b&gt;bold &amp; bright&lt;/b&gt;');
  });

  test('reads back the QR code the generator just made', async ({ page }) => {
    const payload = 'https://opendrawer.app/round-trip-check';
    await page.goto('/tools/qr-code');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#qr-url', payload);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download PNG' }).click(),
    ]);
    const png = await readFile(await download.path());

    await page.goto('/tools/code-reader');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#code-reader-file').setInputFiles({ name: 'code.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByRole('status')).toContainText('QR code read', { timeout: 15_000 });
    await expect(page.locator('#code-reader-text')).toHaveValue(payload);
    await expect(page.getByRole('status')).toContainText('looks like a web address');
  });

  test('writes a TIFF the reader opens again after a browser conversion', async ({ page }) => {
    await page.goto('/tools/convert-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const tiff = await readFile('tests/fixtures/plain-none.tiff');
    await page.locator('#convert-input').setInputFiles({ name: 'flat.tiff', mimeType: 'image/tiff', buffer: tiff });
    await page.selectOption('#convert-format', 'tiff');
    await page.getByRole('button', { name: 'Convert the images' }).click();
    await expect(page.locator('#convert-heading')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download' }).first().click(),
    ]);
    expect(download.suggestedFilename()).toBe('flat-converted.tiff');
    const written = await decodeTiff(new Uint8Array(await readFile(await download.path())));
    expect(written.ok).toBe(true);
    if (!written.ok) return;
    expect([written.width, written.height]).toEqual([16, 16]);
    expect([...written.rgba.slice(0, 3)]).toEqual([200, 30, 60]);
  });

  test('rasterises an SVG without running what is inside it', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await page.goto('/tools/convert-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" onload="alert(1)">',
      '<script>alert(1)</script>',
      '<image href="https://example.com/tracker.png" width="10" height="10"/>',
      '<rect width="120" height="80" fill="#c00"/>',
      '</svg>',
    ].join('');
    await page.locator('#convert-input').setInputFiles({ name: 'drawing.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
    await page.selectOption('#convert-format', 'png');
    await page.getByRole('button', { name: 'Convert the images' }).click();
    await expect(page.locator('#convert-heading')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download' }).first().click(),
    ]);
    expect(pngSize(await readFile(await download.path()))).toEqual({ width: 120, height: 80 });
    expect(requests.filter((url) => url.includes('example.com'))).toEqual([]);
  });

  test('reads the largest picture out of an .ico', async ({ page }) => {
    await page.goto('/tools/convert-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#convert-input').setInputFiles({ name: 'app.ico', mimeType: 'image/x-icon', buffer: makeIco() });
    await page.selectOption('#convert-format', 'png');
    await page.getByRole('button', { name: 'Convert the images' }).click();
    await expect(page.locator('#convert-heading')).toBeVisible();
    await expect(page.getByText('48 × 48')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download' }).first().click(),
    ]);
    expect(pngSize(await readFile(await download.path()))).toEqual({ width: 48, height: 48 });
  });

  test('turns a two-sheet workbook into a ZIP of CSVs', async ({ page }) => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['a', 'b'], [1, 2]]), 'First');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['x'], [3]]), 'Second');
    const bytes = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    await page.goto('/tools/xlsx-to-csv');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#xlsx-file').setInputFiles({
      name: 'two-sheets.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: bytes,
    });
    await page.getByRole('button', { name: 'Convert to CSV' }).click();
    await expect(page.getByRole('status')).toContainText('2 sheets and 4 rows read');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download all sheets as ZIP/ }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('two-sheets-csv.zip');
    const zip = new Uint8Array(await readFile(await download.path()));
    const entries = await unzip(zip);
    expect(entries.map((entry) => entry.name).sort()).toEqual(['First.csv', 'Second.csv']);
    const text = new TextDecoder().decode(entries.find((entry) => entry.name === 'First.csv')?.bytes);
    expect(text).toBe('a,b\n1,2');
  });

  test('writes a workbook Excel can read from pasted CSV', async ({ page }) => {
    await page.goto('/tools/csv-to-xlsx');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#csv-source', 'name;qty\nBolt;4\nNut;9');
    await page.selectOption('#csv-delimiter2', 'semicolon');
    await page.fill('#csv-sheet', 'Stock');
    await page.getByRole('button', { name: 'Convert to .xlsx' }).click();
    await expect(page.getByRole('status')).toContainText('3 rows and 2 columns');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download .*\.xlsx/ }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('table.xlsx');
    const workbook = XLSX.read(await readFile(await download.path()), { type: 'buffer' });
    expect(workbook.SheetNames).toEqual(['Stock']);
    expect(XLSX.utils.sheet_to_json(workbook.Sheets.Stock!, { header: 1 })).toEqual([
      ['name', 'qty'],
      ['Bolt', 4],
      ['Nut', 9],
    ]);
  });

  test('writes a Word file whose headings our reader finds', async ({ page }) => {
    await page.goto('/tools/text-to-docx');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#text-docx-title', 'Field notes');
    await page.fill('#text-docx-source', '# Kickoff\n\nWe met on Monday.\n\n## Decisions\n- ship it');
    await page.getByRole('button', { name: 'Make the .docx' }).click();
    await expect(page.getByRole('status')).toContainText('paragraphs written');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download .docx' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('Field notes.docx');
    const document = await readDocx(new Uint8Array(await readFile(await download.path())));
    expect(document.ok).toBe(true);
    if (!document.ok) return;
    expect(document.paragraphs.map((paragraph) => paragraph.text)).toContain('We met on Monday.');
    expect(document.paragraphs.some((paragraph) => paragraph.level === 2 && paragraph.text === 'Decisions')).toBe(true);
  });

  test('writes a slide deck whose slides our reader finds', async ({ page }) => {
    await page.goto('/tools/text-to-pptx');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#pptx-title', 'Launch');
    await page.fill('#pptx-source', '# One\n- first point\n\n# Two\n- second point');
    await page.getByRole('button', { name: 'Make the .pptx' }).click();
    await expect(page.getByRole('status')).toContainText('2 slides written', { timeout: 30_000 });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download .pptx' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('Launch.pptx');
    const deck = await readPptx(new Uint8Array(await readFile(await download.path())));
    expect(deck.ok).toBe(true);
    if (!deck.ok) return;
    expect(deck.slides.length).toBe(2);
    expect(deck.slides[0]?.lines.some((line) => line.text.includes('first point'))).toBe(true);
  });

  test('shows counts and clarity estimates for pasted text', async ({ page }) => {
    await page.goto('/tools/text-statistics');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#statistics-text', 'The cat sat on the mat. It was a good day.');
    await expect(page.locator('#stat-words')).toHaveText('11');
    await expect(page.locator('#stat-sentences')).toHaveText('2');
    await expect(page.locator('#readability-score')).toContainText('100');
    await expect(page.locator('#readability-level')).toHaveText('Very easy');
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page.getByText('No text yet. Paste something to see the counts.')).toBeVisible();
  });

  test('sorts, dedupes and replaces text locally', async ({ page }) => {
    await page.goto('/tools/text-transform');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#transform-text', 'banana\nApple\napple');
    await page.getByRole('button', { name: 'Sort A–Z' }).click();
    await expect(page.locator('#transform-text')).toHaveValue('Apple\napple\nbanana');
    await page.getByRole('button', { name: 'Remove duplicate lines' }).click();
    await expect(page.locator('#transform-text')).toHaveValue('Apple\nbanana');

    await page.fill('#transform-find', 'apple');
    await page.fill('#transform-replace', 'cherry');
    await page.getByRole('button', { name: 'Replace all' }).click();
    await expect(page.locator('#transform-text')).toHaveValue('cherry\nbanana');
    await expect(page.getByRole('status')).toContainText('Replaced 1 occurrence.');

    await page.getByRole('button', { name: 'Undo last change' }).click();
    await expect(page.locator('#transform-text')).toHaveValue('Apple\nbanana');
  });

  test('checks spelling, fixes it and keeps the text local', async ({ page }) => {
    await page.goto('/tools/writing-check');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.fill('#writing-text', 'I recieve the the report.');
    await page.getByRole('button', { name: 'Check the text' }).click();
    await expect(page.getByRole('status')).toContainText('Found 2 issues', { timeout: 60_000 });
    await expect(page.getByText('"recieve" may be misspelled.')).toBeVisible();

    await page.getByRole('button', { name: 'Fix all spelling' }).click();
    await expect(page.locator('#writing-text')).toHaveValue('I receive the the report.');
    await page.getByRole('button', { name: 'Fix all mechanical' }).click();
    await expect(page.locator('#writing-text')).toHaveValue('I receive the report.');

    await page.fill('#writing-text', 'I recieve the report.');
    await page.fill('#allow-word', 'recieve');
    await page.getByRole('button', { name: 'Allow word' }).click();
    await page.getByRole('button', { name: 'Check the text' }).click();
    await expect(page.getByRole('status')).toContainText('Found 0 issues');
    await page.getByRole('button', { name: 'Stop ignoring recieve' }).click();
    await expect(page.getByRole('status')).toContainText('Found 1 issue');
  });

  test('builds the quick switcher on first open and jumps to a tool', async ({ page }) => {
    await page.goto('/tools/qr-code');
    // The rows are fetched, not rendered into the page: 95 of them used to cost 67 KB of HTML.
    await expect(page.locator('#quick-switcher-list li')).toHaveCount(0);
    await page.click('#nav-quick-open');
    await expect(page.locator('#quick-switcher-list li')).toHaveCount(95, { timeout: 20_000 });

    await page.fill('#quick-switcher-input', 'merge');
    await expect(page.locator('#quick-switcher-list li:not([hidden])')).toHaveCount(1);
    await page.locator('#quick-switcher-list li:not([hidden]) a').click();
    await expect(page).toHaveURL(/\/tools\/merge-pdf$/);
  });

  test('paints a white box on a page and hands back a readable PDF', async ({ page }) => {
    const source = await PDFDocument.create();
    source.addPage([595, 842]);
    const bytes = Buffer.from(await source.save());

    await page.goto('/tools/whiteout');
    // A tall window, so a whole A4 preview is on screen and the drag happens where it is visible.
    await page.setViewportSize({ width: 900, height: 1600 });
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#whiteout-input').setInputFiles({ name: 'invoice.pdf', mimeType: 'application/pdf', buffer: bytes });
    await expect(page.locator('.whiteout-stage canvas')).toBeVisible({ timeout: 30_000 });
    // The canvas appears before the page is drawn, and drawing ignores pointers, so wait for it.
    await expect(page.getByRole('status')).toContainText('Drag a box over anything to cover', { timeout: 30_000 });
    await page.locator('.whiteout-stage').scrollIntoViewIfNeeded();

    // A drag across the rendered page: real pointer events from the mouse, so the box maths runs.
    const stage = await page.locator('.whiteout-stage canvas').boundingBox();
    if (!stage) throw new Error('the page preview has no size');
    await page.mouse.move(stage.x + 40, stage.y + 40);
    await page.mouse.down();
    await page.mouse.move(stage.x + 260, stage.y + 90, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.whiteout-box')).toHaveCount(1);

    await page.getByRole('button', { name: 'Paint 1 box white' }).click();
    await expect(page.locator('#whiteout-result-heading')).toBeVisible({ timeout: 60_000 });
    // The warning that the covered content survives is the product, not decoration.
    await expect(page.getByRole('status')).toContainText('The content underneath is still in the file');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download the PDF' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('invoice-whiteout.pdf');
    const saved = await readFile(await download.path());
    const reopened = await PDFDocument.load(saved);
    expect(reopened.getPageCount()).toBe(1);
  });

  test('imposes eight pages as four booklet spreads', async ({ page }) => {
    await page.goto('/tools/booklet-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#booklet-input').setInputFiles({
      name: 'eight.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(8),
    });
    await expect(page.getByRole('status')).toContainText('8 pages ready');
    await page.getByRole('button', { name: 'Make the booklet' }).click();
    await expect(page.getByRole('status')).toContainText('Made 4 sheets from 8 pages', {
      timeout: 30_000,
    });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('eight-booklet.pdf');
    const pdf = await PDFDocument.load(readFileSync((await saved.path())!));
    expect(pdf.getPageCount()).toBe(4);
    expect(Math.abs(pdf.getPage(0).getWidth() - 841.89)).toBeLessThan(0.01);
    expect(Math.abs(pdf.getPage(0).getHeight() - 595.28)).toBeLessThan(0.01);
  });

  test('redacts by destroying the text on the affected page', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 1400 });
    await page.goto('/tools/redact-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#redact-input').setInputFiles({
      name: 'memo.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(2, { labelPrefix: 'Secret' }),
    });
    const canvas = page.locator('.redact-stage canvas');
    await canvas.waitFor({ timeout: 30_000 });
    await expect(page.getByText('Drag a box over anything that must disappear')).toBeVisible({
      timeout: 30_000,
    });
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    await page.mouse.move(box!.x + box!.width * 0.1, box!.y + box!.height * 0.15);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width * 0.1, box!.y + box!.height * 0.2);
    await page.mouse.move(box!.x + box!.width * 0.9, box!.y + box!.height * 0.35, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByText('1 box on this page')).toBeVisible();
    await page.getByRole('button', { name: /Redact 1 area/ }).click();
    await expect(page.getByRole('status')).toContainText('Redacted 1 page', { timeout: 60_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    const bytes = readFileSync((await saved.path())!);
    const pdfDocument = await getDocument({
      data: new Uint8Array(bytes),
      useWorkerFetch: false,
      useSystemFonts: false,
    }).promise;
    const first = await (await pdfDocument.getPage(1)).getTextContent();
    const second = await (await pdfDocument.getPage(2)).getTextContent();
    expect(first.items.map((item) => ('str' in item ? item.str : '')).join('')).toBe('');
    expect(second.items.map((item) => ('str' in item ? item.str : '')).join('')).toContain(
      'Secret 2',
    );
  });

  test('splits a PDF at its top-level bookmarks', async ({ page }) => {
    const bookmarked = await makeBookmarkedPdf(5, [
      { title: 'Introduction', page: 1 },
      { title: 'Methods', page: 3 },
    ]);

    await page.goto('/tools/split-by-bookmarks');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#bookmarks-input').setInputFiles({
      name: 'paper.pdf',
      mimeType: 'application/pdf',
      buffer: bookmarked,
    });
    await expect(page.getByRole('status')).toContainText('Found 2 bookmarks');
    await page.getByRole('button', { name: 'Split at the bookmarks' }).click();
    await expect(page.getByRole('status')).toContainText('Made 2 sections', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the ZIP' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('paper-bookmarks.zip');
  });

  test('edits the document title and downloads the updated PDF', async ({ page }) => {
    await page.goto('/tools/edit-metadata');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#metadata-input').setInputFiles({
      name: 'report.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(1, { title: 'Old title', author: 'QA' }),
    });
    await expect(page.locator('#metadata-title')).toHaveValue('Old title');
    await expect(page.locator('#metadata-author')).toHaveValue('QA');
    await page.fill('#metadata-title', 'New title');
    await page.fill('#metadata-keywords', 'audit, 2026');
    await page.getByRole('button', { name: 'Save the details' }).click();
    await expect(page.getByRole('status')).toContainText('Updated the details of 1 page', {
      timeout: 30_000,
    });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('report-metadata.pdf');
    const pdf = await PDFDocument.load(readFileSync((await saved.path())!));
    expect(pdf.getTitle()).toBe('New title');
    expect(pdf.getKeywords()).toBe('audit 2026');
    expect(pdf.getPageCount()).toBe(1);
  });

  test('lays five pages out on two A4 sheets', async ({ page }) => {
    await page.goto('/tools/n-up-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#nup-input').setInputFiles({
      name: 'five.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(5),
    });
    await expect(page.getByRole('status')).toContainText('5 pages ready');
    await page.selectOption('#nup-count', '4');
    await page.getByRole('button', { name: 'Make the sheets' }).click();
    await expect(page.getByRole('status')).toContainText('Made 2 sheets from 5 pages', {
      timeout: 30_000,
    });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('five-4up.pdf');
    const pdf = await PDFDocument.load(readFileSync((await saved.path())!));
    expect(pdf.getPageCount()).toBe(2);
    expect(Math.abs(pdf.getPage(0).getWidth() - 595.28)).toBeLessThan(0.01);
  });

  test('extracts a raster image and downloads a real PNG', async ({ page }) => {
    const pdf = await PDFDocument.create();
    const imagePage = pdf.addPage([400, 500]);
    const embedded = await pdf.embedPng(makePng(200));
    imagePage.drawImage(embedded, { x: 60, y: 120, width: 200, height: 200 });

    await page.goto('/tools/extract-images');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#extract-images-input').setInputFiles({
      name: 'brochure.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    });
    await page.getByRole('button', { name: 'Extract the images' }).click();
    await expect(page.getByRole('status')).toContainText('Found 1 image', { timeout: 30_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PNG' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('brochure-image-001.png');
    const bytes = readFileSync((await saved.path())!);
    expect(bytes.subarray(0, 8).toString('latin1')).toBe('\x89PNG\r\n\x1a\n');
  });

  test('fills a text field and flattens the form', async ({ page }) => {
    const pdf = await PDFDocument.create();
    const formPage = pdf.addPage([595.28, 841.89]);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const form = pdf.getForm();
    const name = form.createTextField('full_name');
    name.setText('Ada Lovelace');
    name.addToPage(formPage, { x: 72, y: 700, width: 240, height: 24, font });
    const agree = form.createCheckBox('agree');
    agree.addToPage(formPage, { x: 72, y: 660, width: 16, height: 16 });

    await page.goto('/tools/fill-forms');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#fill-input').setInputFiles({
      name: 'application.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    });
    await expect(page.getByRole('status')).toContainText('2 fields ready');

    await page.fill('#field-full_name', 'Grace Hopper');
    await page.check('#field-agree');
    await page.getByRole('button', { name: 'Fill the form' }).click();
    await expect(page.getByRole('status')).toContainText('Filled 2 fields and flattened', {
      timeout: 30_000,
    });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('application-filled.pdf');
    const out = await PDFDocument.load(readFileSync((await saved.path())!));
    expect(out.getForm().getFields().length).toBe(0);
  });

  test('optimises a PDF losslessly and reports the outcome', async ({ page }) => {
    await page.goto('/tools/compress-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#compress-input').setInputFiles({
      name: 'office.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(30),
    });
    await expect(page.getByRole('status')).toContainText('30 pages ready');
    await page.getByRole('button', { name: 'Optimise the PDF' }).click();
    await expect(page.getByRole('status')).toContainText(/Saved \d+%|already as small/, {
      timeout: 60_000,
    });
  });

  test('protects a PDF, then unlocks the downloaded copy with the same password', async ({ page }) => {
    await page.goto('/tools/protect-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#protect-input').setInputFiles({
      name: 'contract.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(1),
    });
    await page.fill('#protect-password', 'correct horse battery');
    await page.fill('#protect-confirm', 'correct horse battery');
    await page.getByRole('button', { name: 'Add the password' }).click();
    await expect(page.getByRole('status')).toContainText('Protected 1 page', { timeout: 60_000 });

    const protectedDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const protectedFile = await protectedDownload;
    expect(protectedFile.suggestedFilename()).toBe('contract-protected.pdf');
    const protectedPath = await protectedFile.path();
    await expect(PDFDocument.load(readFileSync(protectedPath!))).rejects.toThrow();

    await page.goto('/tools/unlock-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#unlock-input').setInputFiles({
      name: 'contract-protected.pdf',
      mimeType: 'application/pdf',
      buffer: readFileSync(protectedPath!),
    });
    await page.fill('#unlock-password', 'correct horse battery');
    await page.getByRole('button', { name: 'Remove the password' }).click();
    await expect(page.getByRole('status')).toContainText('Unlocked 1 page', { timeout: 60_000 });

    const openDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the PDF' }).click();
    const openFile = await openDownload;
    const pdf = await PDFDocument.load(readFileSync((await openFile.path())!));
    expect(pdf.getPageCount()).toBe(1);
  });

  test('refuses a file that is not a PDF in Repair and explains why', async ({ page }) => {
    await page.goto('/tools/repair-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#repair-input').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not a pdf', 'utf8'),
    });
    await page.getByRole('button', { name: 'Repair the PDF' }).click();
    await expect(page.getByText('does not start like a PDF')).toBeVisible();
  });

  test('refuses more than 20 OCR pages and serves the OCR assets itself', async ({ page, request }) => {
    await page.goto('/tools/ocr-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#ocr-input').setInputFiles({
      name: 'long.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(21),
    });
    await page.fill('#ocr-range', '1-21');
    await expect(page.getByText(/OCR stops at 20 pages/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Read the text (OCR)' })).toBeDisabled();

    expect((await request.get('/ocr/worker.min.js')).status()).toBe(200);
    expect((await request.get('/ocr/core/tesseract-core-simd-lstm.wasm')).status()).toBe(200);
    expect((await request.get('/ocr/lang/eng.traineddata.gz')).status()).toBe(200);
  });

  test('renders a page as WebP and disables unsupported formats', async ({ page }) => {
    await page.goto('/tools/pdf-to-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    const avifSupported = await page.evaluate(() =>
      document.createElement('canvas').toDataURL('image/avif').startsWith('data:image/avif'),
    );
    expect(await page.locator('#render-format option[value="avif"]').isDisabled()).toBe(
      !avifSupported,
    );

    await page.selectOption('#render-format', 'webp');
    await page.selectOption('#render-dpi', '72');
    await page.fill('#render-range', '1');
    await page.locator('#render-file').setInputFiles({
      name: 'one-page.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(1),
    });
    await expect(page.getByRole('status')).toContainText('1 page rendered', { timeout: 60_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download the WEBP/ }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('one-page-page-001.webp');
    const path = await saved.path();
    const bytes = readFileSync(path!);
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('RIFF');
    expect(bytes.subarray(8, 12).toString('latin1')).toBe('WEBP');
  });

  test('validates range live, collapses >5 files in disclosure, and cancels mid-render', async ({ page }) => {
    await page.goto('/tools/pdf-to-image');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    const rangeInput = page.locator('#render-range');
    await rangeInput.fill('5-2');
    await expect(rangeInput).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#render-range-error')).toBeVisible();
    await rangeInput.fill('');
    await expect(rangeInput).not.toHaveAttribute('aria-invalid', 'true');

    await page.selectOption('#render-format', 'jpeg');
    await page.selectOption('#render-dpi', '72');
    await page.locator('#render-file').setInputFiles({
      name: 'six-pages.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(6),
    });

    await expect(page.getByRole('status')).toContainText('6 pages rendered', { timeout: 60_000 });
    const disclosure = page.locator('.file-disclosure');
    await expect(disclosure).toBeVisible();
    await expect(disclosure.locator('.file-list li').first()).toBeHidden();
    await disclosure.locator('summary').click();
    await expect(disclosure.locator('.file-list li')).toHaveCount(6);

    await page.selectOption('#render-dpi', '300');
    await page.locator('#render-file').setInputFiles({
      name: 'thirty-pages.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(30),
    });
    const cancelBtn = page.getByRole('button', { name: 'Cancel' });
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();
    await expect(page.locator('#render-progress')).toBeHidden();
    await expect(page.getByRole('status')).toContainText('Rendering cancelled.');
  });

  test('compares two PDF versions and lists the changed lines', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/tools/compare-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#compare-left-input').setInputFiles({
      name: 'old.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(1),
    });
    await page.locator('#compare-right-input').setInputFiles({
      name: 'new.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(1, { labelPrefix: 'Revised' }),
    });
    await page.getByRole('button', { name: 'Compare the files' }).click();
    await expect(page.getByRole('status')).toContainText('1 added, 1 removed', { timeout: 60_000 });
    await expect(page.getByText('+ Revised 1')).toBeVisible();
    await expect(page.getByText('− Page 1')).toBeVisible();

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
  });

  test('stacks a PDF into one tall image without leaving the origin', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/tools/pdf-to-longimage');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#longimage-input').setInputFiles({
      name: 'stack.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(2),
    });
    await page.getByRole('button', { name: 'Stack all pages' }).click();
    await expect(page.getByRole('status')).toContainText('Stacked 2 pages', { timeout: 60_000 });
    await expect(page.getByText('800 × 2,263 px')).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the image' }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('stack-long.png');

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
  });

  test('offers the translated page only to browsers that ask for it', async ({ browser }) => {
    const spanish = await browser.newContext({ locale: 'es-ES' });
    const spanishPage = await spanish.newPage();
    await spanishPage.goto('/');
    const hint = spanishPage.locator('#lang-hint');
    await expect(hint).toBeVisible();
    await expect(hint.getByRole('link', { name: 'Ver en español' })).toHaveAttribute('href', '/es/');
    await spanishPage.getByRole('button', { name: 'Stay in English' }).click();
    await expect(hint).toBeHidden();
    await spanish.close();

    const english = await browser.newContext({ locale: 'en-GB' });
    const englishPage = await english.newPage();
    await englishPage.goto('/');
    await expect(englishPage.locator('#lang-hint')).toBeHidden();
    await english.close();
  });

  test('serves the translated landing pages with a working language switcher', async ({ page }) => {
    await page.goto('/');
    expect(await page.locator('html').getAttribute('lang')).toBe('en');
    expect(await page.locator('html').getAttribute('dir')).toBe('ltr');
    const switcher = page.locator('.site-footer__lang');
    await expect(switcher.getByRole('link', { name: 'Español' })).toHaveAttribute('href', '/es/');
    await expect(switcher.getByRole('link', { name: 'English' })).toHaveAttribute('aria-current', 'true');

    await page.goto('/es/');
    expect(await page.locator('html').getAttribute('lang')).toBe('es');
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Privacidad' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Herramientas de archivos');
    await expect(page.getByRole('link', { name: 'Ver todas las herramientas' })).toHaveAttribute('href', '/#tools');

    await page.goto('/ar/');
    expect(await page.locator('html').getAttribute('dir')).toBe('rtl');
    expect(await page.locator('html').getAttribute('lang')).toBe('ar');
    await expect(page.locator('link[rel="alternate"][hreflang="es"]')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'الرئيسية' })).toBeVisible();
  });

  test('registers the offline service worker and serves the fallback', async ({ page }) => {
    await page.goto('/tools/inspect-pdf');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    const registered = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return registration.active !== null;
    });
    expect(registered, 'a service worker must control the page').toBe(true);

    const offline = await page.evaluate(async () => {
      const response = await fetch('/offline/');
      return response.status;
    });
    expect(offline).toBe(200);

    const origin = new URL(page.url()).origin;
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await page.reload();
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
  });

  test('still makes a QR code with the network switched off', async ({ page, context }) => {
    await page.goto('/tools/qr-code');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    // A reload puts this page in the runtime cache, which is what answers when the network dies.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
      }
    });
    await page.reload();
    await expect(page.locator('[data-ready="true"]')).toBeVisible();

    await context.setOffline(true);
    try {
      await page.reload();
      await expect(page.locator('[data-ready="true"]')).toBeVisible();
      await expect(page.getByRole('status')).toContainText('Version ');
      await page.fill('#qr-url', 'https://example.org/offline-check');
      await expect(page.locator('.qr-preview canvas')).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });

  test('runs the raster ladder in a worker for a tiny target', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/tools/compress-to-size');
    await expect(page.locator('[data-ready="true"]')).toBeVisible();
    await page.locator('#compress-size-input').setInputFiles({
      name: 'one.pdf',
      mimeType: 'application/pdf',
      buffer: await createPdf(5),
    });
    await page.fill('#compress-size-target', '1');
    await page.getByRole('button', { name: 'Compress to the target' }).click();
    await expect(page.getByRole('status')).toContainText('Could not reach 1 KB', { timeout: 120_000 });
    await expect(page.getByText('This tool could not reach 1 KB')).toBeVisible();

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) return false;
      return new URL(url).origin !== origin;
    });
    expect(foreign, 'requests that left the origin').toEqual([]);
  });
});
