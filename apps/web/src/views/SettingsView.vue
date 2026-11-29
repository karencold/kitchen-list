<script setup lang="ts">
import { LOCALES, readBackup, type Backup, type Locale } from '@kitchen-list/shared'
import { ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import BottomSheet from '@/components/BottomSheet.vue'
import ScreenHeader from '@/components/ScreenHeader.vue'
import { useExport } from '@/composables/useExport'
import { showToast } from '@/composables/useToast'
import { APP_VERSION, SOURCE_URL } from '@/config'
import { useI18n } from '@/i18n'
import { formatDate, formatDateTime, localDate } from '@/lib/dates'
import { nowIso } from '@/lib/ids'
import { useListStore } from '@/stores/list'

const store = useListStore()
const { t, locale } = useI18n()
const exporter = useExport()
const fileInput = ref<HTMLInputElement | null>(null)
const pending = ref<Backup | null>(null)

function setLanguage(next: Locale) {
  void store.setLanguage(next)
}

/**
 * On touch devices the share sheet offers "Save to Files"; elsewhere a plain
 * download. Both are local: nothing is uploaded.
 */
async function exportBackup() {
  const json = store.backupJson()
  const name = `kitchen-list-${localDate(nowIso())}.json`
  const file = new File([json], name, { type: 'application/json' })
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      download(file)
    }
  } else {
    download(file)
  }
  await store.markBackedUp()
  showToast(t('settings.exported'))
}

function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const result = readBackup(await file.text())
  if (!result.ok) {
    showToast(t('settings.backupInvalid'))
    return
  }
  pending.value = result.backup
}

function restore() {
  if (!pending.value) return
  store.restoreBackup(pending.value.state)
  pending.value = null
  showToast(t('settings.restored'))
}
</script>

<template>
  <div class="screen">
    <ScreenHeader :title="t('settings.title')" back />
    <main class="content stack">
      <section class="card">
        <h2>{{ t('settings.language') }}</h2>
        <div class="segmented" role="radiogroup" :aria-label="t('settings.language')">
          <button
            v-for="option in LOCALES"
            :key="option"
            type="button"
            role="radio"
            class="btn"
            :class="{ 'btn-primary': locale === option }"
            :aria-checked="locale === option"
            @click="setLanguage(option)"
          >
            {{ t(`lang.${option}`) }}
          </button>
        </div>
      </section>

      <section class="card">
        <h2>{{ t('settings.ai') }}</h2>
        <p class="muted small">{{ t('settings.aiHint') }}</p>
        <button type="button" class="btn btn-block" @click="exporter.copyInstructions()">
          <AppIcon name="copy" :size="18" /> {{ t('menu.copyInstructions') }}
        </button>
      </section>

      <section id="backup" class="card">
        <h2>{{ t('settings.backup') }}</h2>
        <p class="muted small">{{ t('settings.backupHint') }}</p>
        <p class="small">
          {{
            t('settings.lastBackup', {
              date: store.meta?.last_backup_at ? formatDate(store.meta.last_backup_at, locale) : t('settings.never'),
            })
          }}
        </p>
        <div class="btn-row">
          <button type="button" class="btn" @click="exportBackup">{{ t('settings.export') }}</button>
          <button type="button" class="btn" @click="fileInput?.click()">{{ t('settings.import') }}</button>
        </div>
        <input ref="fileInput" class="visually-hidden" type="file" accept="application/json,.json" tabindex="-1" @change="onFile">
      </section>

      <section class="card">
        <h2>{{ t('settings.sync') }}</h2>
        <p class="muted small">{{ t('settings.syncHint') }}</p>
      </section>

      <section class="card">
        <h2>{{ t('settings.about') }}</h2>
        <p class="muted small">{{ t('settings.aboutBody') }}</p>
        <p class="small"><a :href="SOURCE_URL" target="_blank" rel="noopener noreferrer">{{ t('settings.source') }}</a></p>
        <p class="muted small">{{ t('settings.version', { version: APP_VERSION }) }}</p>
      </section>
    </main>

    <BottomSheet :open="pending !== null" :title="t('settings.restoreTitle')" @close="pending = null">
      <p>{{ t('settings.restoreBody', { date: pending ? formatDateTime(pending.exported_at, locale) : '' }) }}</p>
      <div class="btn-row">
        <button type="button" class="btn" @click="pending = null">{{ t('common.cancel') }}</button>
        <button type="button" class="btn btn-danger armed" @click="restore">{{ t('settings.restoreConfirm') }}</button>
      </div>
    </BottomSheet>
  </div>
</template>

<style scoped>
.card p {
  margin: 0 0 10px;
}

.segmented {
  display: flex;
  gap: 8px;
}

.segmented .btn {
  flex: 1;
}
</style>
