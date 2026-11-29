import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { captureInstallPrompt } from './lib/installPrompt'
import { router } from './router'
import './styles/base.css'

// Chromium fires this early; keep it for the install banner.
captureInstallPrompt()

// The service worker is registered by UpdateBanner ("prompt" mode, never auto-reload).
createApp(App).use(createPinia()).use(router).mount('#app')
