// SPDX-License-Identifier: AGPL-3.0-or-later
// Image tools. Split from the editing catalogue to keep files small.

import type { ToolEntry } from './tools';

export const imageTools: ToolEntry[] = [
  {
    id: 'compress-image',
    name: 'Compress image',
    category: 'Images',
    group: 'Optimise & secure',
    accent: 'images',
    short: 'Smaller JPEG, WebP or PNG.',
    blurb: 'Resize and re-encode a photo or screenshot locally and see the before and after size.',
  },
  {
    id: 'resize-image',
    name: 'Resize image',
    category: 'Images',
    group: 'Optimise & secure',
    accent: 'images',
    short: 'New pixel size, quality kept.',
    blurb:
      'Scale one image or a batch by percentage or fit it inside a width and height, keeping the aspect ratio.',
  },
  {
    id: 'crop-image',
    name: 'Crop image',
    category: 'Images',
    group: 'Edit',
    accent: 'images',
    short: 'Crop with exact pixel values.',
    blurb: 'Drag a crop box or type exact pixels, preview the result and download locally.',
  },
  {
    id: 'rotate-image',
    name: 'Rotate image',
    category: 'Images',
    group: 'Edit',
    accent: 'images',
    short: 'Quarter turns and flips.',
    blurb: 'Rotate a photo in 90° steps or mirror it, with an exact preview before download.',
  },
  {
    id: 'convert-image',
    name: 'Image converter',
    category: 'Images',
    group: 'Convert',
    accent: 'images',
    short: 'PNG, JPEG and WebP.',
    blurb: 'Change an image format locally, with transparency kept where the format allows.',
  },
  {
    id: 'image-watermark',
    name: 'Image watermark',
    category: 'Images',
    group: 'Edit',
    accent: 'images',
    short: 'Visible text mark, one corner or tiled.',
    blurb: 'Add a visible text watermark to a photo, in a corner or tiled across it, and download a full-resolution PNG or JPEG.',
  },
  {
    id: 'image-metadata',
    name: 'Photo metadata',
    category: 'Images',
    group: 'Inspect',
    accent: 'images',
    short: 'See and strip EXIF and GPS.',
    blurb: 'Read the camera, time and location data a photo carries, then download a copy with it removed, losslessly.',
  },
  {
    id: 'image-palette',
    name: 'Colour palette',
    category: 'Images',
    group: 'Inspect',
    accent: 'images',
    short: 'The colours a picture is made of.',
    blurb: 'Extract the dominant colours from a photo or screenshot and copy them as hex, CSS variables or JSON.',
  },
  {
    id: 'favicon-generator',
    name: 'Favicon generator',
    category: 'Images',
    group: 'Create',
    accent: 'images',
    short: 'ICO, PNG, manifest and snippet.',
    blurb: 'Turn a logo into a multi-size favicon.ico, platform PNGs, a web manifest and HTML tags.',
  },
];
