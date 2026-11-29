import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Static output only: the site is HTML files plus hashed assets on a CDN.
// `site` is what canonical URLs and the sitemap are built from, so it is read from the
// environment at build time and has a single documented default.
export default defineConfig({
  // SITE_URL wins; on Vercel the production domain is used when the variable is absent,
  // so canonical URLs and the sitemap match the deployed host without extra setup.
  site:
    process.env.SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : 'https://opendrawer.app'),
  output: 'static',
  integrations: [react()],
  security: {
    // Astro hashes its own inline hydration scripts at build time and writes the policy into
    // each page. A hand-written static header cannot know those hashes, so script-src and
    // style-src live here and the static header (public/_headers) carries the rest.
    csp: {
      scriptDirective: {
        // 'wasm-unsafe-eval' is what qpdf, ffmpeg.wasm, Tesseract and heic-decode need.
        resources: ["'self'", "'wasm-unsafe-eval'"],
      },
      styleDirective: {
        // Astro inlines small stylesheets; the hashes cover their content.
        resources: ["'self'", "'unsafe-inline'"],
      },
      directives: [
        "default-src 'self'",
        "worker-src 'self' blob:",
        "img-src 'self' blob: data:",
        "media-src 'self' blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        // frame-ancestors is deliberately absent: a <meta> policy cannot carry it (browsers
        // ignore it and log a console error), so it lives in public/_headers, which is the
        // only place a host actually honours it.
      ],
    },
  },
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    // ffmpeg.wasm's worker is an ES module; the default IIFE worker format cannot load it.
    worker: { format: 'es' },
    build: {
      // Keep worker and WASM handling straightforward for the engine chunks.
      target: 'es2022',
      assetsInlineLimit: 0,
    },
  },
});
