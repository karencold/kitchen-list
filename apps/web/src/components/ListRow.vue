<script setup lang="ts">
import type { ItemStatus } from '@kitchen-list/shared'
import { computed, ref } from 'vue'
import { useRowGestures } from '@/composables/useRowGestures'
import { useI18n } from '@/i18n'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ name: string; quantity: string | null; note: string | null; status: ItemStatus }>()
const emit = defineEmits<{ tap: []; swipe: []; edit: [] }>()
const { t } = useI18n()

// Gestures live on the whole row, so a swipe can start anywhere, the ⋮ button included.
// A plain tap on ⋮ is left to its own click handler (which also covers the keyboard).
const row = ref<HTMLElement | null>(null)
const { offset } = useRowGestures(row, {
  onTap: () => emit('tap'),
  onSwipeLeft: () => emit('swipe'),
  onLongPress: () => emit('edit'),
})

const swipeLabel = computed(() => (props.status === 'unavailable' ? t('edit.markAvailable') : t('list.notInStore')))
</script>

<template>
  <li class="row-wrap" :class="`is-${status}`">
    <div v-if="offset" class="row-reveal" aria-hidden="true">
      <AppIcon name="slash" :size="18" />
      <span>{{ swipeLabel }}</span>
    </div>
    <div
      ref="row"
      class="row"
      :style="offset ? { transform: `translateX(${offset}px)`, transition: 'none' } : undefined"
    >
      <div
        class="row-toggle"
        role="button"
        tabindex="0"
        :aria-pressed="status === 'taken'"
        :aria-label="t('list.rowLabel', { name })"
        @keydown.enter.prevent="emit('tap')"
        @keydown.space.prevent="emit('tap')"
      >
        <span class="tick" aria-hidden="true">
          <AppIcon v-if="status === 'taken'" name="check" :size="16" />
        </span>
        <span class="row-main">
          <span class="row-name">{{ name }}</span>
          <span v-if="note || status === 'unavailable'" class="row-note">
            <span v-if="status === 'unavailable'" class="badge badge-warn">{{ t('list.notInStore') }}</span>
            {{ note }}
          </span>
        </span>
        <span v-if="quantity" class="row-qty">{{ quantity }}</span>
      </div>
      <button
        type="button"
        class="row-more"
        data-row-menu
        :aria-label="t('list.rowMenu', { name })"
        aria-haspopup="dialog"
        @click="emit('edit')"
      >
        <AppIcon name="more" :size="20" />
      </button>
    </div>
  </li>
</template>

<style scoped>
.row-wrap {
  position: relative;
  overflow: hidden;
}

.row-reveal {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  padding-right: 16px;
  background: var(--warn-soft);
  color: var(--warn);
  font-weight: 600;
  font-size: 0.875rem;
}

.row {
  position: relative;
  display: flex;
  align-items: stretch;
  min-height: 52px;
  padding-left: var(--gutter);
  background: var(--surface);
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: pan-y;
  transition: transform 0.18s ease;
}

.row-toggle {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
}

/* Full row height and a 48 px wide target; the dots line up with the gutter. */
.row-more {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--tap);
  min-height: var(--tap);
  margin-left: 4px;
  margin-right: calc(var(--gutter) - 14px);
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.row-more:active {
  background: var(--surface-2);
}

.tick {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 24px;
  height: 24px;
  border: 2px solid var(--border);
  border-radius: 7px;
  color: var(--accent-fg);
}

.row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.row-name {
  overflow-wrap: anywhere;
}

.row-note {
  font-size: 0.8125rem;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.row-qty {
  flex: none;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.is-taken .tick {
  background: var(--accent);
  border-color: var(--accent);
}

.is-taken .row-name {
  text-decoration: line-through;
  color: var(--muted);
}

.is-unavailable .row-name,
.is-unavailable .row-qty {
  opacity: 0.6;
}

.is-unavailable .tick {
  border-style: dashed;
}
</style>
