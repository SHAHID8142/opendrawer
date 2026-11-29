// SPDX-License-Identifier: AGPL-3.0-or-later
// sitemap.xml: every public route, with the build date so crawlers know when it changed.
import type { APIRoute } from 'astro';
import { tools } from '../lib/tools';
import { LOCALES, TRANSLATED_LOCALES } from '../lib/i18n';

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL('https://opendrawer.app');
  const lastmod = new Date().toISOString().slice(0, 10);
  // /offline is the service-worker fallback and is marked noindex, so it stays out.
  const translated = TRANSLATED_LOCALES.map((locale) => LOCALES[locale].path);
  const paths = ['/', '/privacy', ...tools.map((tool) => `/tools/${tool.id}`), ...translated];
  const urls = paths
    .map((path) => `  <url><loc>${new URL(path, base).href}</loc><lastmod>${lastmod}</lastmod></url>`)
    .join('\n');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
