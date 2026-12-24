import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://cuewise.app',
  output: 'static',
  trailingSlash: 'always',
  // The default, 'jsx', drops a space at a line break, which joins words to the link after them.
  compressHTML: true,
  image: { domains: ['assets.cuewise.app'] },
  // The noindex meta tag does not keep a page out of the sitemap; this filter does.
  integrations: [
    sitemap({ filter: (page) => !page.includes('/uninstall/') && !page.includes('/feedback/') }),
  ],
});
