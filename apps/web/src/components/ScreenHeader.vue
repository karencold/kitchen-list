<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useI18n } from '@/i18n'
import AppIcon from './AppIcon.vue'

defineProps<{ title: string; back?: boolean }>()

const { t } = useI18n()
const router = useRouter()

/** Standalone mode has no browser back button, so every sub-screen has this one. */
function goBack() {
  const state = window.history.state as { back?: string | null } | null
  if (state?.back) router.back()
  else void router.replace('/')
}
</script>

<template>
  <header class="app-header">
    <button v-if="back" type="button" class="icon-btn" :aria-label="t('common.back')" @click="goBack">
      <AppIcon name="back" />
    </button>
    <h1>{{ title }}</h1>
    <slot />
  </header>
</template>
