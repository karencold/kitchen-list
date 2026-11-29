<script setup lang="ts">
import { ref, watch } from 'vue'
import { useExport } from '@/composables/useExport'
import { useI18n } from '@/i18n'
import { useListStore } from '@/stores/list'
import AppIcon from './AppIcon.vue'
import BottomSheet from './BottomSheet.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const store = useListStore()
const { t } = useI18n()
const exporter = useExport()

/** After confirming, the sheet offers «Скопировать итог» (SPEC §6). */
const finishedTripId = ref<string | null>(null)

watch(
  () => props.open,
  (open) => {
    if (open) finishedTripId.value = null
  },
)

function finish() {
  finishedTripId.value = store.finishTrip()
  if (!finishedTripId.value) emit('close')
}
</script>

<template>
  <BottomSheet :open="open" :title="finishedTripId ? t('finish.doneTitle') : t('finish.title')" @close="emit('close')">
    <template v-if="!finishedTripId">
      <p class="summary">{{ t('finish.summary', { ...store.summary }) }}</p>
      <p class="muted small">{{ t('finish.body') }}</p>
      <button type="button" class="btn btn-primary btn-block" @click="finish">{{ t('finish.confirm') }}</button>
    </template>
    <template v-else>
      <p class="muted">{{ t('finish.doneBody') }}</p>
      <button type="button" class="btn btn-primary btn-block" @click="exporter.copyResult(finishedTripId)">
        <AppIcon name="copy" :size="18" /> {{ t('finish.copyResult') }}
      </button>
      <button type="button" class="btn btn-block" @click="emit('close')">{{ t('common.close') }}</button>
    </template>
  </BottomSheet>
</template>

<style scoped>
.summary {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
}
</style>
