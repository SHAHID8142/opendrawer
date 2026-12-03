// SPDX-License-Identifier: AGPL-3.0-or-later
// The long half of the search index: each tool's blurb, keyed by id. These words are the ones that
// make "powerpoint" find text-to-pptx and "svg" find the QR tools, but they are not worth blocking
// the first keystroke on, so the home page fetches them after /tool-index.json has answered.
import type { APIRoute } from 'astro';
import { tools } from '../lib/tools';

export const GET: APIRoute = () => {
  const blurbs: Record<string, string> = {};
  for (const tool of tools) blurbs[tool.id] = tool.blurb;

  return new Response(JSON.stringify(blurbs), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
    },
  });
};
