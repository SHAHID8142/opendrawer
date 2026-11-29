// SPDX-License-Identifier: AGPL-3.0-or-later
// Decode a file with createImageBitmap, falling back to an <img> for formats Chromium's bitmap
// decoder rejects, plus dedicated readers for icons (an .ico holds several sizes and the
// browser picks one silently) and SVG (sanitised and sized before it is drawn).

import { bestIcoEntry, decodeIcoDib, icoEntryBytes, readIcoDirectory, type IcoEntry } from './ico-read.ts';
import { prepareSvgMarkup } from './svg-raster.ts';
import { decodeTiff, isTiff } from './tiff-read.ts';

export interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

/** HEIC/HEIF files carry a brand string at offset 8 inside an `ftyp` box. */
function isHeic(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  if (bytes[4] !== 0x66 || bytes[5] !== 0x74 || bytes[6] !== 0x79 || bytes[7] !== 0x70) return false;
  const brand = String.fromCharCode(bytes[8] ?? 0, bytes[9] ?? 0, bytes[10] ?? 0, bytes[11] ?? 0);
  return brand === 'heic' || brand === 'heix' || brand === 'mif1' || brand === 'hevc' || brand === 'hevx';
}

/** The icon and SVG readers are the only paths that can produce their own pixels. */
async function fromPixels(width: number, height: number, rgba: Uint8ClampedArray): Promise<DecodedImage | null> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const imageData = context.createImageData(width, height);
  imageData.data.set(rgba);
  context.putImageData(imageData, 0, 0);
  const bitmap = await createImageBitmap(canvas);
  canvas.width = 0;
  canvas.height = 0;
  return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
}

/** Icons: pick the largest entry and decode it, PNG-wrapped or plain bitmap. */
async function decodeIco(bytes: Uint8Array, entries: IcoEntry[]): Promise<DecodedImage | null> {
  const entry = bestIcoEntry(entries);
  if (!entry) return null;
  const payload = icoEntryBytes(bytes, entry);
  if (entry.kind === 'png') {
    const bitmap = await createImageBitmap(new Blob([payload as BlobPart], { type: 'image/png' }));
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  }
  const dib = decodeIcoDib(payload);
  if (!dib.ok) return null;
  return fromPixels(dib.width, dib.height, dib.rgba);
}

/** TIFF: no browser decodes it, so the whole file goes through the local reader. */
async function decodeTiffFile(file: File): Promise<DecodedImage | null> {
  const decoded = await decodeTiff(new Uint8Array(await file.arrayBuffer()));
  if (!decoded.ok) return null;
  return fromPixels(decoded.width, decoded.height, decoded.rgba);
}

/** SVG: sanitise, size, then draw through an <img> so no script inside it can run. */
async function decodeSvg(text: string): Promise<DecodedImage | null> {
  const prepared = prepareSvgMarkup(text);
  if (!prepared.ok) return null;
  const url = URL.createObjectURL(new Blob([prepared.markup], { type: 'image/svg+xml' }));
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    return {
      source: image,
      width: prepared.width,
      height: prepared.height,
      close: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

async function decodeHeic(file: File): Promise<DecodedImage | null> {
  const mod = (await import('heic-decode')) as {
    default: (options: { buffer: Uint8Array }) => Promise<{ width: number; height: number; data: Uint8ClampedArray }>;
  };
  const decode = mod.default;
  const buffer = new Uint8Array(await file.arrayBuffer());
  const { width, height, data } = await decode({ buffer });
  if (width === 0 || height === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const imageData = context.createImageData(width, height);
  imageData.data.set(data);
  context.putImageData(imageData, 0, 0);
  const bitmap = await createImageBitmap(canvas);
  return {
    source: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    close: () => bitmap.close(),
  };
}

export async function decodeImageFile(file: File): Promise<DecodedImage | null> {
  // Sniff the container first: an .ico is small and cheap to read, and its MIME type is often
  // blank or wrong when it came from a website download.
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const icoEntries = readIcoDirectory(head.length === file.size ? head : new Uint8Array(await file.arrayBuffer()));
  if (icoEntries) {
    try {
      const decoded = await decodeIco(new Uint8Array(await file.arrayBuffer()), icoEntries);
      if (decoded) return decoded;
    } catch {
      // Fall through to the browser decoders below.
    }
  }
  const sniff = new TextDecoder().decode(head).replace(/^\uFEFF/, '').trimStart();
  if (sniff.startsWith('<svg') || (sniff.startsWith('<?xml') && sniff.includes('<svg'))) {
    try {
      const decoded = await decodeSvg(await file.text());
      if (decoded) return decoded;
    } catch {
      // Fall through: a broken drawing is reported as an unreadable file.
    }
  }
  if (isTiff(head)) {
    try {
      const decoded = await decodeTiffFile(file);
      if (decoded) return decoded;
    } catch {
      // Fall through so the caller sees a single "could not decode" message.
    }
  }

  try {
    const bitmap = await createImageBitmap(file);
    if (bitmap.width === 0 || bitmap.height === 0) {
      bitmap.close();
      return null;
    }
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  } catch {
    // createImageBitmap failed: the format may need the <img> pipeline (SVG) or the
    // heic-decode WASM fallback (HEIC on non-Safari browsers).
  }

  // HEIC: confirm the brand before loading the WASM decoder.
  if (isHeic(head.slice(0, 12))) {
    try {
      return await decodeHeic(file);
    } catch {
      return null;
    }
  }

  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    if (image.naturalWidth === 0 || image.naturalHeight === 0) {
      URL.revokeObjectURL(url);
      return null;
    }
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}
