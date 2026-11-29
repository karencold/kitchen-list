<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useSheetLayer } from '@/composables/useSheetLayer'
import { useI18n } from '@/i18n'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const panel = ref<HTMLElement | null>(null)
const layer = useSheetLayer(() => props.open)
let returnFocus: HTMLElement | null = null

onKeyStroke('Escape', () => {
  if (props.open && layer.isTop()) emit('close')
})

watch(
  () => props.open,
  async (open) => {
    // Keep the page locked while any sheet is open (sheets can stack).
    document.body.style.overflow = layer.anyOpen() ? 'hidden' : ''
    if (open) {
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      await nextTick()
      panel.value?.focus()
    } else {
      returnFocus?.focus()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (props.open && !layer.anyOpen()) document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open" class="sheet-backdrop" @click.self="emit('close')">
        <div ref="panel" class="sheet" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1">
          <header class="sheet-header">
            <h2>{{ title }}</h2>
            <button type="button" class="icon-btn" :aria-label="t('common.close')" @click="emit('close')">
              <AppIcon name="close" />
            </button>
          </header>
          <div class="sheet-body">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgb(0 0 0 / 0.4);
}

.sheet {
  width: 100%;
  max-width: var(--max);
  max-height: 88dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--surface);
  border-radius: 20px 20px 0 0;
  box-shadow: var(--shadow);
  padding: 4px var(--gutter) calc(16px + env(safe-area-inset-bottom));
  outline: none;
}

.sheet-header {
  display: flex;
  align-items: center;
  gap: 8px;
  position: sticky;
  top: 0;
  background: var(--surface);
  padding-top: 8px;
}

.sheet-header h2 {
  flex: 1;
  margin: 0;
  font-size: 1.1rem;
}

.sheet-header .icon-btn {
  margin-right: -12px;
}

.sheet-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 4px;
}

.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 0.18s ease;
}

.sheet-enter-active .sheet,
.sheet-leave-active .sheet {
  transition: transform 0.22s ease;
}

.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}

.sheet-enter-from .sheet,
.sheet-leave-to .sheet {
  transform: translateY(40px);
}

@media (prefers-reduced-motion: reduce) {
  .sheet-enter-active,
  .sheet-leave-active,
  .sheet-enter-active .sheet,
  .sheet-leave-active .sheet {
    transition: none;
  }
}
</style>
