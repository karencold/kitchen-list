<script setup lang="ts">
import { currentToast, dismissToast } from '@/composables/useToast'

function runAction() {
  const toast = currentToast.value
  if (!toast?.action) return
  dismissToast(toast.id)
  toast.action.run()
}
</script>

<template>
  <div class="toast-region" aria-live="polite">
    <div v-if="currentToast" :key="currentToast.id" class="toast" role="status">
      <span>{{ currentToast.message }}</span>
      <button v-if="currentToast.action" type="button" class="toast-action" @click="runAction">
        {{ currentToast.action.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.toast-region {
  position: fixed;
  left: 0;
  right: 0;
  bottom: calc(88px + env(safe-area-inset-bottom));
  z-index: 60;
  display: flex;
  justify-content: center;
  padding: 0 var(--gutter);
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: calc(var(--max) - 2 * var(--gutter));
  min-height: var(--tap);
  padding: 6px 8px 6px 16px;
  border-radius: var(--radius-sm);
  background: var(--fg);
  color: var(--bg);
  box-shadow: var(--shadow);
  pointer-events: auto;
}

.toast span {
  flex: 1;
}

.toast-action {
  min-height: 40px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--accent-soft);
  font-weight: 700;
  cursor: pointer;
}
</style>
