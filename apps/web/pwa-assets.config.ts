import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

const BRAND = '#2f7d4f'

// Regenerate the PNG icons in public/ after changing public/favicon.svg:
//   pnpm --filter @kitchen-list/web icons
// The PNGs are committed, so builds and CI don't need the image toolchain.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: BRAND } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: BRAND } },
  },
  images: ['public/favicon.svg'],
})
