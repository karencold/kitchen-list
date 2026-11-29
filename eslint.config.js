import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import vueParser from 'vue-eslint-parser'

// CLAUDE.md hard rule: apart from loading the app, nothing leaves the device.
const NO_NETWORK = 'No network in Phase 1 (CLAUDE.md "No network" rule).'
const networkGlobals = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({
  name,
  message: NO_NETWORK,
}))
const networkProperties = [
  ...['window', 'globalThis', 'self'].flatMap((object) =>
    ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((property) => ({
      object,
      property,
      message: NO_NETWORK,
    })),
  ),
  { object: 'navigator', property: 'sendBeacon', message: NO_NETWORK },
]

// CLAUDE.md hard rule: components never touch persisted state directly.
const PERSISTENCE_ONLY =
  'Only src/db and src/stores may touch IndexedDB. Components dispatch ops through the store.'

export default defineConfig(
  { ignores: ['**/dist/**', '**/dev-dist/**', '**/node_modules/**', '**/coverage/**', '.claude/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
        sourceType: 'module',
      },
    },
    rules: {
      // Pure formatting rules: they force short elements onto several lines.
      'vue/singleline-html-element-content-newline': 'off',
      'vue/max-attributes-per-line': 'off',
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,vue}'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: [
      '*.{js,mjs}',
      'scripts/**/*.{js,mjs}',
      'apps/web/vite.config.ts',
      'apps/web/vitest.config.ts',
      'apps/web/build/**/*.ts',
      'packages/*/vitest.config.ts',
    ],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['apps/web/src/**/*.{ts,vue}', 'packages/shared/src/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', ...networkGlobals],
      'no-restricted-properties': ['error', ...networkProperties],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,vue}'],
    ignores: ['apps/web/src/db/**', 'apps/web/src/stores/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'idb', message: PERSISTENCE_ONLY }],
          patterns: [{ group: ['@/db', '@/db/*', '**/db', '**/db/*'], message: PERSISTENCE_ONLY }],
        },
      ],
    },
  },
)
