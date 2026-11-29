<script setup lang="ts">
import { useI18n } from '@/i18n'
import { manualCopyText } from '@/lib/share'
import BottomSheet from './BottomSheet.vue'

const { t } = useI18n()

function selectAll(event: Event) {
  ;(event.target as HTMLTextAreaElement).select()
}
</script>

<template>
  <BottomSheet :open="manualCopyText !== null" :title="t('common.manualCopyTitle')" @close="manualCopyText = null">
    <p class="muted small">{{ t('common.manualCopyBody') }}</p>
    <textarea class="textarea" readonly :value="manualCopyText ?? ''" rows="10" @focus="selectAll" />
    <button type="button" class="btn btn-block" @click="manualCopyText = null">{{ t('common.close') }}</button>
  </BottomSheet>
</template>
