import type { Plugin } from 'vite'

/**
 * Phase 1 Content Security Policy (SPEC §7). GitHub Pages cannot set response
 * headers, so the production index.html carries it as a meta tag.
 * `connect-src 'self'` also enforces the "no network" rule. Do not loosen in Phase 1.
 */
export const PHASE1_CSP =
  "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'"

/** Injects the CSP meta tag in production builds only (Vite HMR needs websockets in dev). */
export function cspPlugin(): Plugin {
  return {
    name: 'kitchen-list:csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: PHASE1_CSP },
          injectTo: 'head-prepend',
        },
      ],
    },
  }
}
