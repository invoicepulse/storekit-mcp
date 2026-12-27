import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';
import { resolveTheme } from './scripts/themes.mjs';
import { writeThemeArtifacts } from './scripts/theme-css.mjs';

// SSR on Cloudflare Workers. platformProxy lets `astro dev` read bindings
// (D1, R2, vars) from wrangler.jsonc locally.
// Tailwind v4 is wired via its Vite plugin (the old @astrojs/tailwind
// integration is deprecated).

// The build carries every design; the merchant picks one in Admin. Reading the
// default here fails the build early if theme.config.json names a missing design.
const theme = resolveTheme();
writeThemeArtifacts();

// Stamp every build with its default design. The deploy scripts refuse to ship an
// artifact whose stamp disagrees with theme.config.json, so `deploy --skip-build`
// cannot ship a build made before the default changed.
const themeStamp = {
  name: 'minshop:theme-stamp',
  hooks: {
    'astro:build:done': async () => {
      const { writeFileSync, mkdirSync } = await import('node:fs');
      mkdirSync(new URL('./dist', import.meta.url).pathname, { recursive: true });
      writeFileSync(
        new URL('./dist/theme.json', import.meta.url).pathname,
        `${JSON.stringify({ theme: theme.id }, null, 2)}\n`,
      );
    },
  },
};

export default defineConfig({
  output: 'server',
  integrations: [themeStamp],
  // Replaced by the equivalent middleware guard so the bearer-capability
  // /pay/otk_… form can support clients that omit Origin without weakening
  // cookie-authenticated Admin/account forms.
  security: { checkOrigin: false },
  adapter: cloudflare({
    // Keep Cloudflare Images opt-in. The adapter otherwise auto-provisions an
    // IMAGES binding even though minshop stores and serves originals from R2.
    imageService: 'passthrough',
    platformProxy: { enabled: true },
  }),
  vite: {
    plugins: [tailwindcss()],
  },
});
