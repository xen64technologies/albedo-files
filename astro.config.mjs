// @ts-check
import { defineConfig } from 'astro/config';

// Replace `site` with your final domain (used for canonical URLs, OG tags, sitemap).
export default defineConfig({
  site: 'https://albedofiles.pages.dev',
  output: 'static',
  devToolbar: { enabled: false },
  trailingSlash: 'ignore',
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  build: { inlineStylesheets: 'auto' },
});
