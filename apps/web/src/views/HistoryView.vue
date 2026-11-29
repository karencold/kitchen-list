<script setup lang="ts">
import type { Trip } from '@kitchen-list/shared'
import ScreenHeader from '@/components/ScreenHeader.vue'
import { useI18n } from '@/i18n'
import { formatDateTime } from '@/lib/dates'
import { useListStore } from '@/stores/list'

const store = useListStore()
const { t, locale } = useI18n()

function counts(trip: Trip) {
  const out = { taken: 0, unavailable: 0, pending: 0 }
  for (const line of trip.lines ?? []) out[line.outcome] += 1
  return out
}
</script>

<template>
  <div class="screen">
    <ScreenHeader :title="t('history.title')" back />
    <main class="content stack">
      <p v-if="store.trips.length === 0" class="muted empty">{{ t('history.empty') }}</p>
      <ul v-else class="rows">
        <li v-for="trip in store.trips" :key="trip.id">
          <RouterLink :to="`/history/${trip.id}`" class="trip-link">
            <span class="trip-date">{{ formatDateTime(trip.finished_at ?? trip.started_at, locale) }}</span>
            <span class="muted small">{{ t('history.counts', counts(trip)) }}</span>
          </RouterLink>
        </li>
      </ul>
    </main>
  </div>
</template>

<style scoped>
.empty {
  padding: 24px 4px;
  text-align: center;
}

.trip-link {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 60px;
  padding: 8px var(--gutter);
  color: inherit;
  text-decoration: none;
}

.trip-date {
  font-weight: 600;
}
</style>
