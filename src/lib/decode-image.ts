// SPDX-License-Identifier: AGPL-3.0-or-later
// Decode a file with createImageBitmap, falling back to an <img> for SVG and other formats
// that Chromium's bitmap decoder rejects, and to heic-decode for HEIC photos on browsers
// that cannot read them natively.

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

  // HEIC: read the first 12 bytes to confirm the brand before loading the WASM decoder.
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (isHeic(head)) {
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
