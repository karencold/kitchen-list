<script setup lang="ts">
import { formatQuantity, parseList, type ImportRow, type ItemFields } from '@kitchen-list/shared'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import ScreenHeader from '@/components/ScreenHeader.vue'
import { showToast } from '@/composables/useToast'
import { UNDO_IMPORT_MS } from '@/config'
import { useI18n } from '@/i18n'
import { pendingImport } from '@/lib/hashImport'
import { isIos, isStandalone } from '@/lib/platform'
import { copyText } from '@/lib/share'
import { useListStore } from '@/stores/list'

const store = useListStore()
const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()

const text = ref('')
const includeChecked = ref(false)
const excluded = ref<Set<number>>(new Set())
const showSkipped = ref(false)
const iosHandoff = ref(false)
const textarea = ref<HTMLTextAreaElement | null>(null)

onMounted(() => {
  // Share target (Android): /import?text=… — read it, then drop it from the URL.
  const shared = [route.query.text, route.query.url, route.query.title].find(
    (value): value is string => typeof value === 'string' && value.trim() !== '',
  )
  if (shared) {
    text.value = shared
    void router.replace({ path: '/import' })
  }
})

// A `#import=` link, on mount or while this screen is already open.
watch(
  () => [pendingImport.text, pendingImport.invalidLink] as const,
  ([pending, invalid]) => {
    if (pending) {
      text.value = pending
      // iOS: a link opens Safari, whose storage is separate from the installed app (SPEC §5).
      iosHandoff.value = pendingImport.fromLink && isIos() && !isStandalone()
    }
    if (invalid) showToast(t('import.linkInvalid'))
    pendingImport.text = null
    pendingImport.fromLink = false
    pendingImport.invalidLink = false
  },
  { immediate: true },
)

// Line numbers change with the text, so row toggles reset.
watch(text, () => {
  excluded.value = new Set()
})

const parsed = computed(() => parseList(text.value))
const options = computed(() => ({ includeChecked: includeChecked.value, excludedLines: excluded.value }))
const plan = computed(() => store.previewImport(parsed.value, options.value))
const importCount = computed(() => plan.value.counts.new + plan.value.counts.add + plan.value.counts.merge)
const hasChecked = computed(() => parsed.value.sections.some((section) => section.items.some((item) => item.checked)))
const skippedRows = computed(() => plan.value.groups.flatMap((group) => group.rows.filter((row) => row.action === 'checked')))
const skippedCount = computed(() => skippedRows.value.length + plan.value.skipped.length)
const hasRows = computed(() => plan.value.groups.some((group) => group.rows.length > 0))

async function paste() {
  try {
    const clip = await navigator.clipboard.readText()
    if (clip.trim()) text.value = clip
  } catch {
    showToast(t('import.pasteFailed'))
    textarea.value?.focus()
  }
}

function toggleRow(row: ImportRow) {
  const next = new Set(excluded.value)
  if (next.has(row.lineNo)) next.delete(row.lineNo)
  else next.add(row.lineNo)
  excluded.value = next
}

function quantity(fields: Pick<ItemFields, 'quantity' | 'unit'>): string {
  return fields.quantity !== null && fields.unit !== null ? formatQuantity(fields.quantity, fields.unit, locale.value) : ''
}

function mergeLabel(row: ImportRow): string {
  if (!row.before || !row.after) return ''
  if (row.before.quantity === row.after.quantity && row.before.unit === row.after.unit) return t('import.noteAdded')
  return row.before.quantity === null ? `→ ${quantity(row.after)}` : `${quantity(row.before)} → ${quantity(row.after)}`
}

function confirm() {
  const result = store.confirmImport(parsed.value, options.value)
  if (!result) {
    showToast(t('import.nothing'))
    return
  }
  void router.replace('/')
  showToast(t('import.done', { n: result.count }), {
    timeout: UNDO_IMPORT_MS,
    action: {
      label: t('common.undo'),
      run: () => {
        store.undoImport(result.op)
        showToast(t('import.undone'))
      },
    },
  })
}
</script>

<template>
  <div class="screen">
    <ScreenHeader :title="t('import.title')" back />

    <main class="content stack has-bottom-bar">
      <section v-if="iosHandoff" class="card">
        <h2>{{ t('import.iosTitle') }}</h2>
        <p class="muted small">{{ t('import.iosBody') }}</p>
        <button type="button" class="btn btn-primary btn-block" @click="copyText(text).then(() => showToast(t('common.copied')))">
          <AppIcon name="copy" :size="18" /> {{ t('import.iosCopy') }}
        </button>
      </section>

      <button type="button" class="btn btn-block" @click="paste">
        <AppIcon name="import" :size="20" /> {{ t('import.paste') }}
      </button>
      <label class="visually-hidden" for="import-text">{{ t('import.textLabel') }}</label>
      <textarea
        id="import-text"
        ref="textarea"
        v-model="text"
        class="textarea"
        rows="8"
        spellcheck="false"
        :placeholder="t('import.placeholder')"
      />

      <label v-if="hasChecked" class="check">
        <input v-model="includeChecked" type="checkbox">
        <span>{{ t('import.includeChecked') }}</span>
      </label>

      <template v-if="hasRows">
        <section v-for="group in plan.groups" :key="group.sectionId ?? group.name" :aria-label="group.name">
          <h2 class="section-title">
            {{ group.name }}
            <span v-if="group.isNew" class="badge badge-accent">{{ t('import.newSection') }}</span>
          </h2>
          <ul class="rows">
            <li v-for="row in group.rows" :key="row.lineNo" class="preview-row" :class="{ off: row.action === 'excluded' || row.action === 'checked' }">
              <label class="check">
                <input
                  type="checkbox"
                  :checked="row.action !== 'excluded' && row.action !== 'checked'"
                  :disabled="row.action === 'checked'"
                  :aria-label="t('import.includeRow')"
                  @change="toggleRow(row)"
                >
                <span class="preview-main">
                  <span>{{ row.name }}</span>
                  <span class="preview-meta">
                    <span v-if="row.action === 'new'" class="badge badge-accent">{{ t('import.newProduct') }}</span>
                    <span v-if="row.action === 'merge'" class="badge">{{ mergeLabel(row) }}</span>
                    <span v-if="row.action === 'unchanged'" class="badge">{{ t('import.unchanged') }}</span>
                    <span v-if="row.action === 'checked'" class="badge">{{ t('import.reasonChecked') }}</span>
                    <span v-if="row.status === 'unavailable'" class="badge badge-warn">{{ t('import.unavailable') }}</span>
                    <span v-if="row.note" class="muted small">{{ row.note }}</span>
                  </span>
                </span>
                <span class="row-qty">{{ quantity(row) }}</span>
              </label>
            </li>
          </ul>
        </section>
      </template>

      <section v-if="skippedCount > 0">
        <button type="button" class="skipped-toggle" :aria-expanded="showSkipped" @click="showSkipped = !showSkipped">
          {{ t('import.skipped', { n: skippedCount }) }}
          <AppIcon name="chevron" :size="18" :class="{ flipped: showSkipped }" />
        </button>
        <ul v-if="showSkipped" class="skipped">
          <li v-for="row in skippedRows" :key="`c${row.lineNo}`">
            <code>{{ row.name }}</code> <span class="muted">— {{ t('import.reasonChecked') }}</span>
          </li>
          <li v-for="line in plan.skipped" :key="`s${line.lineNo}`">
            <code>{{ line.text || '—' }}</code>
            <span class="muted">
              — {{ line.reason === 'too_long' ? t('import.reasonTooLong') : t('import.reasonNoName') }}
            </span>
          </li>
        </ul>
      </section>
    </main>

    <div class="bottom-bar">
      <button type="button" class="btn btn-primary btn-block" :disabled="importCount === 0" @click="confirm">
        {{ importCount === 0 ? t('import.nothing') : t('import.confirm', { n: importCount }) }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.preview-row .check {
  padding: 4px var(--gutter);
  gap: 12px;
}

.preview-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow-wrap: anywhere;
}

.preview-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.row-qty {
  color: var(--muted);
  white-space: nowrap;
}

.off .preview-main,
.off .row-qty {
  opacity: 0.5;
}

.section-title .badge {
  margin-left: 6px;
  text-transform: none;
  letter-spacing: 0;
}

.skipped-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: var(--tap);
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-weight: 600;
  cursor: pointer;
}

.skipped {
  margin: 0;
  padding-left: 20px;
  font-size: 0.875rem;
}

.skipped li {
  margin: 4px 0;
  overflow-wrap: anywhere;
}

.flipped {
  transform: rotate(180deg);
}
</style>
