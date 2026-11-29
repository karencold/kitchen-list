<script setup lang="ts">
import { computed } from 'vue'
import { BACKUP_REMINDER_DAYS } from '@/config'
import { useI18n } from '@/i18n'
import { daysSince } from '@/lib/dates'
import { nowIso } from '@/lib/ids'
import { useListStore } from '@/stores/list'
import AppIcon from './AppIcon.vue'

const store = useListStore()
const { t } = useI18n()

/** SPEC §7: remind every 30 days, dismissible, only once there is data to lose. */
const visible = computed(() => {
  const meta = store.meta
  if (!meta || Object.keys(store.state.products).length === 0) return false
  const now = nowIso()
  if (daysSince(meta.last_backup_at ?? meta.first_run_at, now) < BACKUP_REMINDER_DAYS) return false
  return !meta.backup_reminder_dismissed_at || daysSince(meta.backup_reminder_dismissed_at, now) >= BACKUP_REMINDER_DAYS
})
</script>

<template>
  <div v-if="visible" class="banner" role="status">
    <p class="small">{{ t('backupReminder.body') }}</p>
    <RouterLink class="btn btn-primary" to="/settings#backup">{{ t('backupReminder.action') }}</RouterLink>
    <button
      type="button"
      class="icon-btn"
      :aria-label="t('common.close')"
      @click="store.updateMeta({ backup_reminder_dismissed_at: nowIso() })"
    >
      <AppIcon name="close" :size="18" />
    </button>
  </div>
</template>
