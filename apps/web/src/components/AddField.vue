<script setup lang="ts">
import { parseItemLine, type Product } from '@kitchen-list/shared'
import { computed, ref } from 'vue'
import { showToast } from '@/composables/useToast'
import { useI18n } from '@/i18n'
import { haptic } from '@/lib/platform'
import { useListStore, type AddResult } from '@/stores/list'
import AppIcon from './AppIcon.vue'

const store = useListStore()
const { t } = useI18n()
const text = ref('')
const input = ref<HTMLInputElement | null>(null)

/** Autocomplete matches the name part, so "mil 2 l" still suggests Milk. */
const suggestions = computed<Product[]>(() => {
  const value = text.value.trim()
  if (!value) return []
  return store.search(parseItemLine(value)?.name ?? value)
})

function feedback(result: AddResult) {
  if (result.kind === 'invalid') {
    showToast(t('list.invalid'))
    return
  }
  haptic()
  const key = result.kind === 'add' ? 'list.added' : result.kind === 'merge' ? 'list.merged' : 'list.alreadyThere'
  showToast(t(key, { name: result.name }))
}

function submit() {
  if (!text.value.trim()) return
  const result = store.addText(text.value)
  feedback(result)
  if (result.kind !== 'invalid') text.value = ''
  input.value?.focus()
}

function pick(product: Product) {
  feedback(store.addProduct(product.id, text.value))
  text.value = ''
  input.value?.focus()
}
</script>

<template>
  <div class="add">
    <form class="add-form" role="search" @submit.prevent="submit">
      <label class="visually-hidden" for="add-input">{{ t('list.addLabel') }}</label>
      <input
        id="add-input"
        ref="input"
        v-model="text"
        class="input"
        type="text"
        autocomplete="off"
        enterkeyhint="done"
        :placeholder="t('list.addPlaceholder')"
      >
      <button type="submit" class="icon-btn add-btn" :aria-label="t('list.add')" :disabled="!text.trim()">
        <AppIcon name="plus" />
      </button>
    </form>

    <ul v-if="suggestions.length" class="chips" :aria-label="t('list.suggestions')">
      <li v-for="product in suggestions" :key="product.id">
        <button type="button" class="chip" @click="pick(product)">{{ product.name }}</button>
      </li>
    </ul>
    <template v-else-if="!text && store.frequent.length">
      <p class="chips-title">{{ t('list.frequent') }}</p>
      <ul class="chips">
        <li v-for="product in store.frequent" :key="product.id">
          <button type="button" class="chip" @click="feedback(store.addProduct(product.id))">
            <AppIcon name="plus" :size="16" /> {{ product.name }}
          </button>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.add-form {
  display: flex;
  gap: 8px;
}

.add-btn {
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--accent-fg);
}

.add-btn:disabled {
  background: var(--surface-2);
  color: var(--muted);
}

.chips-title {
  margin: 12px 4px 0;
  font-size: 0.8rem;
  color: var(--muted);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 40px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  cursor: pointer;
}

/* The visible chip is 40 px; the tap area is the full 48 px. */
.chip::after {
  content: '';
  position: absolute;
  inset: -4px 0;
}

.chips li {
  position: relative;
}
</style>
