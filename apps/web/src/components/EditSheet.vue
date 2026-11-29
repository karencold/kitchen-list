<script setup lang="ts">
import {
  DISPLAY_UNITS,
  fromDisplayQuantity,
  formatNumber,
  parseNumber,
  toDisplayQuantity,
  type DisplayUnit,
} from '@kitchen-list/shared'
import { computed, ref, useId, watch } from 'vue'
import { showToast } from '@/composables/useToast'
import { useI18n } from '@/i18n'
import { useListStore } from '@/stores/list'
import AppIcon from './AppIcon.vue'
import BottomSheet from './BottomSheet.vue'

const props = defineProps<{ itemId: string | null }>()
const emit = defineEmits<{ close: [] }>()
const store = useListStore()
const { t, locale } = useI18n()

const item = computed(() => (props.itemId ? (store.state.items[props.itemId] ?? null) : null))
const product = computed(() => (item.value ? (store.state.products[item.value.product_id] ?? null) : null))

const ids = { quantity: useId(), unit: useId(), note: useId(), section: useId() }
const quantity = ref('')
const unit = ref<DisplayUnit | ''>('')
const note = ref('')
const sectionId = ref('')
const armedDelete = ref(false)

watch(
  () => props.itemId,
  () => {
    armedDelete.value = false
    const current = item.value
    if (!current) return
    if (current.quantity !== null && current.unit !== null) {
      const shown = toDisplayQuantity(current.quantity, current.unit)
      quantity.value = formatNumber(shown.value, locale.value)
      unit.value = shown.unit
    } else {
      quantity.value = ''
      unit.value = ''
    }
    note.value = current.note ?? ''
    sectionId.value = product.value?.section_id ?? ''
  },
  { immediate: true },
)

// Closed elsewhere (deleted, finished): close the sheet.
watch(item, (current) => {
  if (props.itemId && (!current || current.deleted_at !== null)) emit('close')
})

const parsedQuantity = computed(() => (quantity.value.trim() ? parseNumber(quantity.value) : null))
const quantityInvalid = computed(
  () => quantity.value.trim() !== '' && (parsedQuantity.value === null || parsedQuantity.value <= 0),
)

function save() {
  const current = item.value
  if (!current || quantityInvalid.value) return
  const value = parsedQuantity.value
  const fields =
    value !== null && value > 0
      ? fromDisplayQuantity(value, unit.value || 'pcs')
      : { quantity: null, unit: null }
  store.updateItem(current.id, { ...fields, note: note.value.trim() || null })
  if (product.value && sectionId.value && sectionId.value !== product.value.section_id) {
    store.setProductSection(product.value.id, sectionId.value)
  }
  emit('close')
}

function toggleUnavailable() {
  if (!item.value) return
  store.toggleUnavailable(item.value.id)
  emit('close')
}

function remove() {
  if (!item.value) return
  if (!armedDelete.value) {
    armedDelete.value = true
    return
  }
  const name = product.value?.name ?? ''
  store.deleteItem(item.value.id)
  showToast(t('edit.deleted', { name }))
  emit('close')
}
</script>

<template>
  <BottomSheet :open="item !== null" :title="product?.name ?? t('edit.title')" @close="emit('close')">
    <form v-if="item" class="stack" @submit.prevent="save">
      <div class="qty-row">
        <div class="field">
          <label :for="ids.quantity">{{ t('edit.quantity') }}</label>
          <input
            :id="ids.quantity"
            v-model="quantity"
            class="input"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            :aria-invalid="quantityInvalid"
          >
        </div>
        <div class="field">
          <label :for="ids.unit">{{ t('edit.unit') }}</label>
          <select :id="ids.unit" v-model="unit" class="select">
            <option value="">{{ t('units.none') }}</option>
            <option v-for="option in DISPLAY_UNITS" :key="option" :value="option">{{ t(`units.${option}`) }}</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label :for="ids.note">{{ t('edit.note') }}</label>
        <input :id="ids.note" v-model="note" class="input" type="text" autocomplete="off" maxlength="200">
      </div>
      <div class="field">
        <label :for="ids.section">{{ t('edit.section') }}</label>
        <select :id="ids.section" v-model="sectionId" class="select">
          <option v-for="section in store.sections" :key="section.id" :value="section.id">{{ section.name }}</option>
        </select>
      </div>

      <button type="submit" class="btn btn-primary btn-block" :disabled="quantityInvalid">{{ t('common.save') }}</button>
      <div class="btn-row">
        <button v-if="item.status !== 'taken'" type="button" class="btn" @click="toggleUnavailable">
          <AppIcon name="slash" :size="18" />
          {{ item.status === 'unavailable' ? t('edit.markAvailable') : t('edit.markUnavailable') }}
        </button>
        <button type="button" class="btn btn-danger" :class="{ armed: armedDelete }" @click="remove">
          <AppIcon name="trash" :size="18" />
          {{ armedDelete ? t('common.confirmDelete') : t('common.delete') }}
        </button>
      </div>
    </form>
  </BottomSheet>
</template>

<style scoped>
.qty-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.input[aria-invalid='true'] {
  border-color: var(--danger);
}
</style>
