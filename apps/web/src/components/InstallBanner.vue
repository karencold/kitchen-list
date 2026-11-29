<script setup lang="ts">
import { computed } from 'vue'
import { INSTALL_SNOOZE_DAYS } from '@/config'
import { useI18n } from '@/i18n'
import { addDays } from '@/lib/dates'
import { nowIso } from '@/lib/ids'
import { installPrompt, promptInstall } from '@/lib/installPrompt'
import { isIos, isStandalone } from '@/lib/platform'
import { useListStore } from '@/stores/list'
import AppIcon from './AppIcon.vue'

const store = useListStore()
const { t } = useI18n()
const ios = isIos()

/** SPEC §7 install onboarding: only in a browser tab, only where installing is possible. */
const visible = computed(() => {
  if (isStandalone() || !store.meta) return false
  const snoozed = store.meta.install_snoozed_until
  if (snoozed && snoozed > nowIso()) return false
  return ios || installPrompt.value !== null
})

function later() {
  void store.updateMeta({ install_snoozed_until: addDays(nowIso(), INSTALL_SNOOZE_DAYS) })
}
</script>

<template>
  <section v-if="visible" class="card install" :aria-label="t('install.title')">
    <h2>{{ t('install.title') }}</h2>
    <p class="muted small">{{ t('install.body') }}</p>
    <ol v-if="ios" class="steps">
      <li><AppIcon name="share" :size="18" /> {{ t('install.iosStep1') }}</li>
      <li><AppIcon name="plus" :size="18" /> {{ t('install.iosStep2') }}</li>
    </ol>
    <p v-if="ios" class="muted small">{{ t('install.iosNote') }}</p>
    <div class="btn-row">
      <button v-if="!ios" type="button" class="btn btn-primary" @click="promptInstall">{{ t('install.button') }}</button>
      <button type="button" class="btn" @click="later">{{ t('common.later') }}</button>
    </div>
  </section>
</template>

<style scoped>
.install p {
  margin: 0 0 10px;
}

.steps {
  margin: 0 0 10px;
  padding-left: 20px;
}

.steps li {
  margin: 4px 0;
}

.steps svg {
  vertical-align: -3px;
  color: var(--accent);
}
</style>
