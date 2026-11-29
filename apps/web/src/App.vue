<script setup lang="ts">
import { useI18n } from '@/i18n'

const { t } = useI18n()
</script>

<template>
  <main class="shell">
    <h1>{{ t('app.name') }}</h1>
    <p class="muted">{{ t('app.placeholder') }}</p>
  </main>
</template>

<style scoped>
.shell {
  padding: 24px 16px;
}

.muted {
  color: var(--muted);
}
</style>
