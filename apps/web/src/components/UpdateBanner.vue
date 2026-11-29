<script setup lang="ts">
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useI18n } from '@/i18n'

const { t } = useI18n()
const HOUR = 60 * 60 * 1000

// registerType "prompt": a new version waits until the user taps Update.
// The app never reloads on its own (SPEC §7).
const { needRefresh, updateServiceWorker } = useRegisterSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (registration) setInterval(() => void registration.update(), HOUR)
  },
})
</script>

<template>
  <div v-if="needRefresh" class="update-banner" role="status">
    <span>{{ t('update.available') }}</span>
    <button type="button" class="btn btn-primary" @click="updateServiceWorker(true)">{{ t('update.reload') }}</button>
  </div>
</template>

<style scoped>
.update-banner {
  position: fixed;
  top: calc(64px + env(safe-area-inset-top));
  left: 50%;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 12px;
  width: min(calc(100% - 2 * var(--gutter)), calc(var(--max) - 2 * var(--gutter)));
  padding: 8px 8px 8px 16px;
  transform: translateX(-50%);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.update-banner span {
  flex: 1;
  font-weight: 600;
}
</style>
