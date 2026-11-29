import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { cspPlugin } from './build/csp.ts'
import { spa404Plugin } from './build/spa404.ts'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  // The app lives at the root of https://list.karencold.com (SPEC §3).
  base: '/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    vue(),
    cspPlugin(),
    spa404Plugin(),
    VitePWA({
      // Never auto-reload: a new version waits until the user accepts the update banner (SPEC §7).
      registerType: 'prompt',
      // Registration goes through `virtual:pwa-register`, bundled with the app.
      // An injected inline script would violate the CSP.
      injectRegister: false,
      // SPEC §7. Icons are generated from public/favicon.svg (`pnpm --filter @kitchen-list/web icons`).
      manifest: {
        id: '/',
        name: 'Kitchen List',
        short_name: 'Kitchen List',
        description: 'A local-first shopping list for people who plan meals with an AI assistant.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#f6f7f5',
        background_color: '#f6f7f5',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Android: share text into the installed app (SPEC §5). GET puts the text in the
        // query string; the SW serves /import from the precache, so it never reaches the host.
        share_target: {
          action: '/import',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        // 404.html is only for GitHub Pages deep links before the SW is installed.
        globIgnores: ['404.html'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
