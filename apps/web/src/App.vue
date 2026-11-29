<script setup lang="ts">
import { onMounted } from 'vue'
import ManualCopySheet from '@/components/ManualCopySheet.vue'
import ToastHost from '@/components/ToastHost.vue'
import UpdateBanner from '@/components/UpdateBanner.vue'
import { useI18n } from '@/i18n'
import { useListStore } from '@/stores/list'

const store = useListStore()
const { t } = useI18n()

onMounted(async () => {
  await store.init()
  // SPEC §7: ask once for persistent storage so the browser doesn't evict the list.
  if (store.meta && !store.meta.persist_requested) {
    await navigator.storage?.persist?.().catch(() => false)
    await store.updateMeta({ persist_requested: true })
  }
})
</script>

<template>
  <RouterView v-if="store.ready" />
  <div v-else class="boot" role="status">{{ t('app.loading') }}</div>
  <p v-if="store.saveError" class="save-error" role="alert">{{ t('list.saveError') }}</p>
  <UpdateBanner />
  <ToastHost />
  <ManualCopySheet />
</template>

<style scoped>
.boot {
  display: grid;
  place-items: center;
  min-height: 100dvh;
  color: var(--muted);
}

.save-error {
  position: fixed;
  top: calc(64px + env(safe-area-inset-top));
  left: var(--gutter);
  right: var(--gutter);
  z-index: 45;
  margin: 0;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  background: var(--danger-soft);
  color: var(--danger);
}
</style>
