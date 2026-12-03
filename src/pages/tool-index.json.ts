// SPDX-License-Identifier: AGPL-3.0-or-later
// The home page's search index, cut down to what is visible on a card: id, name, category, group
// and short line. Blurbs live in /tool-keywords.json, so the first keystroke can match after one
// small fetch instead of waiting for every blurb in the catalogue.
import type { APIRoute } from 'astro';
import { tools } from '../lib/tools';

export const GET: APIRoute = () => {
  const rows = tools.map((tool) => [tool.id, tool.name, tool.category, tool.group, tool.short]);

  return new Response(JSON.stringify(rows), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // Revalidated by the service worker on every visit, so a stale list cannot outlive a deploy.
      'Cache-Control': 'no-cache',
    },
  });
};
