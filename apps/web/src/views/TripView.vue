<script setup lang="ts">
import { formatQuantity, tripResultSections, type TripLine } from '@kitchen-list/shared'
import { computed } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import ScreenHeader from '@/components/ScreenHeader.vue'
import { useExport } from '@/composables/useExport'
import { showToast } from '@/composables/useToast'
import { useI18n } from '@/i18n'
import { formatDateTime } from '@/lib/dates'
import { haptic } from '@/lib/platform'
import { useListStore } from '@/stores/list'

const props = defineProps<{ id: string }>()
const store = useListStore()
const { t, locale } = useI18n()
const exporter = useExport()

const trip = computed(() => store.state.trips[props.id] ?? null)

/** Lines grouped by section, keeping each line for the re-add action. */
const groups = computed(() => {
  const lines = trip.value?.lines ?? []
  let index = 0
  return tripResultSections(trip.value ?? { id: '', started_at: '', finished_at: null, lines: [] }).map((section) => ({
    name: section.name,
    lines: section.lines.map(() => lines[index++] as TripLine),
  }))
})

const OUTCOME_KEY = { taken: 'trip.taken', unavailable: 'trip.unavailable', pending: 'trip.pending' } as const

function readd(line: TripLine) {
  const result = store.readd(line.product_id, line.name, line.quantity, line.unit)
  haptic()
  showToast(
    result.kind === 'unchanged' ? t('list.alreadyThere', { name: line.name }) : t('trip.readded', { name: line.name }),
  )
}
</script>

<template>
  <div class="screen">
    <ScreenHeader :title="trip ? formatDateTime(trip.finished_at ?? trip.started_at, locale) : t('trip.title')" back />
    <main class="content stack">
      <p v-if="!trip" class="muted">{{ t('trip.notFound') }}</p>
      <template v-else>
        <button type="button" class="btn btn-primary btn-block" @click="exporter.copyResult(trip.id)">
          <AppIcon name="copy" :size="18" /> {{ t('finish.copyResult') }}
        </button>
        <p class="muted small">{{ t('trip.readdHint') }}</p>
        <section v-for="group in groups" :key="group.name" :aria-label="group.name">
          <h2 class="section-title">{{ group.name }}</h2>
          <ul class="rows">
            <li v-for="(line, index) in group.lines" :key="`${line.product_id}-${index}`">
              <button type="button" class="line" :class="`is-${line.outcome}`" @click="readd(line)">
                <span class="line-main">
                  <span class="line-name">{{ line.name }}</span>
                  <span class="line-meta">
                    <span class="badge" :class="{ 'badge-accent': line.outcome === 'taken', 'badge-warn': line.outcome === 'unavailable' }">
                      {{ t(OUTCOME_KEY[line.outcome]) }}
                    </span>
                    <span v-if="line.note" class="muted small">{{ line.note }}</span>
                  </span>
                </span>
                <span v-if="line.quantity !== null && line.unit !== null" class="muted">
                  {{ formatQuantity(line.quantity, line.unit, locale) }}
                </span>
                <AppIcon name="plus" :size="18" class="muted" />
              </button>
            </li>
          </ul>
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.line {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 56px;
  padding: 8px var(--gutter);
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.line-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-wrap: anywhere;
}

.line-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
</style>
