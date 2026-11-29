import { createRouter, createWebHistory } from 'vue-router'
import { takeHashImport } from './lib/hashImport'
import ListView from './views/ListView.vue'

/**
 * HTML5 history: the hash is reserved for `#import=` (SPEC §5). GitHub Pages
 * serves 404.html (a copy of index.html) for deep links; after install the
 * service worker's navigation fallback does.
 */
export const router = createRouter({
  history: createWebHistory('/'),
  routes: [
    { path: '/', component: ListView },
    { path: '/import', component: () => import('./views/ImportView.vue') },
    { path: '/sections', component: () => import('./views/SectionsView.vue') },
    { path: '/history', component: () => import('./views/HistoryView.vue') },
    { path: '/history/:id', component: () => import('./views/TripView.vue'), props: true },
    { path: '/settings', component: () => import('./views/SettingsView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior(to, _from, saved) {
    if (saved) return saved
    if (/^#[A-Za-z][\w-]*$/u.test(to.hash)) return { el: to.hash }
    return { top: 0 }
  },
})

// `#import=…` links (SPEC §5), on the first load and on in-app hash changes.
router.beforeEach((to) => (takeHashImport(to.hash) ? { path: '/import', replace: true } : true))
