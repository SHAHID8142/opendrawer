// SPDX-License-Identifier: AGPL-3.0-or-later
// robots.txt, generated so the sitemap URL always matches the host the build targets.
import type { APIRoute } from 'astro';

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL('https://opendrawer.app');
  const body = `User-agent: *
Allow: /
Disallow: /offline/

Sitemap: ${new URL('/sitemap.xml', base).href}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
