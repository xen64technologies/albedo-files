// @ts-check
import { defineConfig } from 'astro/config';

// Hosted on GitHub Pages at https://xen64technologies.github.io/albedo-files/
// Moving to a custom domain or Cloudflare Pages? Change `site` and remove `base`.
export default defineConfig({
  site: 'https://xen64technologies.github.io',
  base: '/albedo-files',
  output: 'static',
  devToolbar: { enabled: false },
  trailingSlash: 'ignore',
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  build: { inlineStylesheets: 'auto' },
});
