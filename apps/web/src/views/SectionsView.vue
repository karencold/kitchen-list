<script setup lang="ts">
import type { Section } from '@kitchen-list/shared'
import { moveArrayElement, useSortable } from '@vueuse/integrations/useSortable'
import { nextTick, ref, watch } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import BottomSheet from '@/components/BottomSheet.vue'
import ScreenHeader from '@/components/ScreenHeader.vue'
import { showToast } from '@/composables/useToast'
import { useI18n } from '@/i18n'
import { useListStore } from '@/stores/list'

const store = useListStore()
const { t } = useI18n()

const order = ref<Section[]>([])
watch(
  () => store.sections,
  (sections) => {
    order.value = [...sections]
  },
  { immediate: true },
)

const listEl = ref<HTMLElement | null>(null)
useSortable(listEl, order, {
  handle: '.drag-handle',
  animation: 150,
  onUpdate(event) {
    if (event.oldIndex === undefined || event.newIndex === undefined) return
    // Reverts Sortable's DOM move; Vue re-renders from the new order.
    moveArrayElement(order, event.oldIndex, event.newIndex, event)
    void nextTick(() => store.reorderSections(order.value.map((section) => section.id)))
  },
})

function move(index: number, delta: number) {
  const ids = order.value.map((section) => section.id)
  const target = index + delta
  if (target < 0 || target >= ids.length) return
  const [id] = ids.splice(index, 1)
  if (id) ids.splice(target, 0, id)
  store.reorderSections(ids)
}

const editingId = ref<string | null>(null)
const editingName = ref('')

function startRename(section: Section) {
  editingId.value = section.id
  editingName.value = section.name
  void nextTick(() => document.getElementById(`rename-${section.id}`)?.focus())
}

function commitRename() {
  if (editingId.value) store.renameSection(editingId.value, editingName.value)
  editingId.value = null
}

const newName = ref('')
function add() {
  store.addSection(newName.value)
  newName.value = ''
}

const deleting = ref<Section | null>(null)
function confirmDelete() {
  const section = deleting.value
  if (!section) return
  store.deleteSection(section.id)
  showToast(t('sections.deleted', { name: section.name }))
  deleting.value = null
}
</script>

<template>
  <div class="screen">
    <ScreenHeader :title="t('sections.title')" back />
    <main class="content stack">
      <ul ref="listEl" class="rows">
        <li v-for="(section, index) in order" :key="section.id" class="section-row">
          <span class="drag-handle" :title="t('sections.drag')" aria-hidden="true"><AppIcon name="drag" /></span>
          <form v-if="editingId === section.id" class="rename" @submit.prevent="commitRename">
            <input
              :id="`rename-${section.id}`"
              v-model="editingName"
              class="input"
              type="text"
              autocomplete="off"
              @blur="commitRename"
              @keydown.escape="editingId = null"
            >
          </form>
          <button
            v-else
            type="button"
            class="section-name"
            :aria-label="t('sections.rename', { name: section.name })"
            @click="startRename(section)"
          >
            {{ section.name }}
            <span v-if="section.is_fallback" class="muted small">{{ t('sections.fallback') }}</span>
          </button>
          <button type="button" class="icon-btn" :aria-label="t('sections.moveUp')" :disabled="index === 0" @click="move(index, -1)">
            <AppIcon name="up" :size="18" />
          </button>
          <button
            type="button"
            class="icon-btn"
            :aria-label="t('sections.moveDown')"
            :disabled="index === order.length - 1"
            @click="move(index, 1)"
          >
            <AppIcon name="down" :size="18" />
          </button>
          <button
            v-if="!section.is_fallback"
            type="button"
            class="icon-btn danger"
            :aria-label="t('common.delete')"
            @click="deleting = section"
          >
            <AppIcon name="trash" :size="18" />
          </button>
          <span v-else class="icon-spacer" />
        </li>
      </ul>

      <form class="add" @submit.prevent="add">
        <input v-model="newName" class="input" type="text" autocomplete="off" :placeholder="t('sections.addPlaceholder')" :aria-label="t('sections.add')">
        <button type="submit" class="btn btn-primary" :disabled="!newName.trim()">
          <AppIcon name="plus" :size="18" /> {{ t('sections.add') }}
        </button>
      </form>
    </main>

    <BottomSheet :open="deleting !== null" :title="t('common.delete')" @close="deleting = null">
      <p>{{ t('sections.deleteConfirm', { name: deleting?.name ?? '', fallback: store.fallback?.name ?? '' }) }}</p>
      <div class="btn-row">
        <button type="button" class="btn" @click="deleting = null">{{ t('common.cancel') }}</button>
        <button type="button" class="btn btn-danger armed" @click="confirmDelete">{{ t('common.delete') }}</button>
      </div>
    </BottomSheet>
  </div>
</template>

<style scoped>
.section-row {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 56px;
  padding: 0 4px;
  background: var(--surface);
}

.drag-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: var(--tap);
  color: var(--muted);
  cursor: grab;
  touch-action: none;
}

.section-name {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-height: var(--tap);
  justify-content: center;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: text;
  overflow-wrap: anywhere;
}

.rename {
  flex: 1;
}

.icon-btn:disabled {
  opacity: 0.3;
}

.danger {
  color: var(--danger);
}

.icon-spacer {
  width: var(--tap);
  flex: none;
}

.add {
  display: flex;
  gap: 8px;
}

.add .btn {
  flex: none;
  white-space: nowrap;
}
</style>
