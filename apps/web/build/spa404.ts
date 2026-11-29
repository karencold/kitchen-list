import type { Plugin } from 'vite'

/**
 * GitHub Pages has no SPA fallback. Serving a copy of index.html as 404.html
 * makes deep links (e.g. /settings, /import?text=…) load the app before the
 * service worker is installed. After that, the SW's navigateFallback takes over.
 */
export function spa404Plugin(): Plugin {
  return {
    name: 'kitchen-list:spa-404',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const index = bundle['index.html']
      if (!index || index.type !== 'asset') {
        this.error('index.html is missing from the bundle')
      }
      this.emitFile({ type: 'asset', fileName: '404.html', source: index.source })
    },
  }
}
