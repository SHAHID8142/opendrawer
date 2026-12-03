// SPDX-License-Identifier: AGPL-3.0-or-later
// The quick-switcher payload. The palette is JavaScript-only, so its 95 rows used to be rendered
// into every page's HTML and cost about 67 KB there. They are built from this list on the first
// open instead, glyphs included, which keeps the rows identical without paying for them up front.
import type { APIRoute } from 'astro';
import { GLYPH_PATHS, type GlyphKind } from '../lib/glyph-paths';
import { categories, tools } from '../lib/tools';

/** Same fallback the ToolGlyph component uses: a tool without its own glyph takes its category's. */
const fallbackByCategory = new Map(categories.map((category) => [category.id, category.tone as GlyphKind]));

export const GET: APIRoute = () => {
  const items = tools.map((tool) => ({
    id: tool.id,
    name: tool.name,
    category: tool.category,
    group: tool.group,
    accent: tool.accent,
    short: tool.short,
    // The home page's filter matches against the same text the palette shows, so the blurb rides
    // here instead of being repeated in every card's HTML.
    blurb: tool.blurb,
    glyph: GLYPH_PATHS[tool.id as GlyphKind] ?? GLYPH_PATHS[fallbackByCategory.get(tool.category) ?? 'documents'],
  }));

  return new Response(JSON.stringify(items), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // Revalidated by the service worker on every open, so a stale list cannot outlive a deploy.
      'Cache-Control': 'no-cache',
    },
  });
};
