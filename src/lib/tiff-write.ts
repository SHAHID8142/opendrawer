// SPDX-License-Identifier: AGPL-3.0-or-later
// Writes a baseline TIFF so the image tools can hand a scan back to a scanner workflow. One
// uncompressed strip, 8-bit RGB: the shape every reader accepts, at the cost of file size.

/** Rows are the unit of a strip; one pass keeps the writer simple and predictable. */
export function writeTiff(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const pixelBytes = width * height * 3;
  const ifdOffset = 8;
  const entryCount = 10;
  const ifdSize = 2 + entryCount * 12 + 4;
  const bitsAt = ifdOffset + ifdSize;
  const dataAt = bitsAt + 6; // BitsPerSample holds three shorts, so it lives outside the entry
  const total = dataAt + pixelBytes;

  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);
  const write16 = (at: number, value: number) => view.setUint16(at, value, true);
  const write32 = (at: number, value: number) => view.setUint32(at, value, true);

  // Header: "II", the magic number, and a pointer to the first directory.
  bytes[0] = 0x49;
  bytes[1] = 0x49;
  write16(2, 42);
  write32(4, ifdOffset);
  write16(ifdOffset, entryCount);

  const entries: [number, number, number, number][] = [
    [256, 4, 1, width], // ImageWidth
    [257, 4, 1, height], // ImageLength
    [258, 3, 3, bitsAt], // BitsPerSample (offset: three values do not fit inline)
    [259, 3, 1, 1], // Compression: none
    [262, 3, 1, 2], // PhotometricInterpretation: RGB
    [273, 4, 1, dataAt], // StripOffsets
    [277, 3, 1, 3], // SamplesPerPixel
    [278, 4, 1, height], // RowsPerStrip: everything in one strip
    [279, 4, 1, pixelBytes], // StripByteCounts
    [284, 3, 1, 1], // PlanarConfiguration: chunky
  ];
  entries.forEach(([tag, type, count, value], index) => {
    const at = ifdOffset + 2 + index * 12;
    write16(at, tag);
    write16(at + 2, type);
    write32(at + 4, count);
    // A SHORT value sits in the first two bytes of the four-byte value field.
    if (type === 3 && count === 1) write16(at + 8, value);
    else write32(at + 8, value);
  });
  // No second directory.
  write32(ifdOffset + 2 + entryCount * 12, 0);

  write16(bitsAt, 8);
  write16(bitsAt + 2, 8);
  write16(bitsAt + 4, 8);

  // Alpha has nowhere to go in a plain RGB TIFF, so composites are flattened by the caller.
  for (let index = 0, at = dataAt; index < width * height; index += 1, at += 3) {
    const source = index * 4;
    bytes[at] = rgba[source] ?? 0;
    bytes[at + 1] = rgba[source + 1] ?? 0;
    bytes[at + 2] = rgba[source + 2] ?? 0;
  }
  return bytes;
}
