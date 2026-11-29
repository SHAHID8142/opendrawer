// SPDX-License-Identifier: AGPL-3.0-or-later
// Copies the single-threaded ffmpeg core into public/ffmpeg so the page can load it from
// this origin. The 32 MB WASM is generated at build time and never committed.
import { copyFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const out = join(root, 'public', 'ffmpeg');
const source = join(root, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');

async function main() {
  const js = join(source, 'ffmpeg-core.js');
  const wasm = join(source, 'ffmpeg-core.wasm');
  if (!existsSync(js) || !existsSync(wasm)) {
    console.warn('Media assets: @ffmpeg/core is not installed, skipping the copy.');
    return;
  }
  await mkdir(out, { recursive: true });
  await copyFile(js, join(out, 'ffmpeg-core.js'));
  await copyFile(wasm, join(out, 'ffmpeg-core.wasm'));
}

await main();
