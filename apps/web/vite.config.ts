import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { cspPlugin } from './build/csp.ts'
import { spa404Plugin } from './build/spa404.ts'

export default defineConfig({
  // The app lives at the root of https://list.karencold.com (SPEC §3).
  base: '/',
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
      // Placeholder manifest; icons, share_target and the full manifest land in step 10.
      manifest: {
        name: 'Kitchen List',
        short_name: 'Kitchen List',
        description: 'A local-first shopping list for people who plan meals with an AI assistant.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#2f7d4f',
        background_color: '#ffffff',
        icons: [],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // 404.html is only for GitHub Pages deep links before the SW is installed.
        globIgnores: ['404.html'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
