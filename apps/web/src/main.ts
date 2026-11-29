import { createApp } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import './styles/base.css'

createApp(App).mount('#app')

// "prompt" mode: a new version waits for the user's consent (update banner, step 10).
// The app never reloads on its own.
registerSW({ immediate: true })
