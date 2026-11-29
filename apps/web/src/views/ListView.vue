<script setup lang="ts">
import { formatQuantity, type Item } from '@kitchen-list/shared'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import AddField from '@/components/AddField.vue'
import AppIcon from '@/components/AppIcon.vue'
import BackupReminder from '@/components/BackupReminder.vue'
import BottomSheet from '@/components/BottomSheet.vue'
import EditSheet from '@/components/EditSheet.vue'
import FinishSheet from '@/components/FinishSheet.vue'
import InstallBanner from '@/components/InstallBanner.vue'
import ListRow from '@/components/ListRow.vue'
import ScreenHeader from '@/components/ScreenHeader.vue'
import { useExport } from '@/composables/useExport'
import { useI18n } from '@/i18n'
import { useListStore } from '@/stores/list'

const store = useListStore()
const router = useRouter()
const { t, locale } = useI18n()
const exporter = useExport()

const menuOpen = ref(false)
const finishOpen = ref(false)
const takenOpen = ref(false)
const editingId = ref<string | null>(null)

function quantityText(item: Item): string | null {
  return item.quantity !== null && item.unit !== null ? formatQuantity(item.quantity, item.unit, locale.value) : null
}

function menu(action: () => void) {
  menuOpen.value = false
  action()
}
</script>

<template>
  <div class="screen">
    <ScreenHeader :title="t('app.name')">
      <button type="button" class="btn btn-primary header-import" @click="router.push('/import')">
        <AppIcon name="import" :size="20" /> {{ t('list.import') }}
      </button>
      <button type="button" class="icon-btn" :aria-label="t('list.menu')" @click="menuOpen = true">
        <AppIcon name="more" />
      </button>
    </ScreenHeader>

    <main class="content stack" :class="{ 'has-bottom-bar': store.taken.length > 0 }">
      <InstallBanner />
      <BackupReminder />
      <AddField />

      <div v-if="store.isEmpty" class="empty">
        <h2>{{ t('list.emptyTitle') }}</h2>
        <p class="muted">{{ t('list.emptyBody') }}</p>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" @click="router.push('/import')">
            <AppIcon name="import" :size="20" /> {{ t('list.import') }}
          </button>
          <button type="button" class="btn" @click="exporter.copyInstructions()">
            <AppIcon name="copy" :size="18" /> {{ t('list.emptyInstructions') }}
          </button>
        </div>
      </div>

      <section v-for="group in store.groups" :key="group.section.id" :aria-label="group.section.name">
        <h2 class="section-title">{{ group.section.name }}</h2>
        <ul class="rows">
          <ListRow
            v-for="item in group.items"
            :key="item.id"
            :name="store.productName(item.product_id)"
            :quantity="quantityText(item)"
            :note="item.note"
            :status="item.status"
            @tap="store.toggleTaken(item.id)"
            @swipe="store.toggleUnavailable(item.id)"
            @edit="editingId = item.id"
          />
        </ul>
      </section>

      <section v-if="store.taken.length" class="taken">
        <button type="button" class="taken-toggle" :aria-expanded="takenOpen" @click="takenOpen = !takenOpen">
          <span>{{ t('list.taken', { n: store.taken.length }) }}</span>
          <AppIcon name="chevron" :size="18" :class="{ flipped: takenOpen }" />
        </button>
        <ul v-if="takenOpen" class="rows">
          <ListRow
            v-for="item in store.taken"
            :key="item.id"
            :name="store.productName(item.product_id)"
            :quantity="quantityText(item)"
            :note="item.note"
            status="taken"
            @tap="store.toggleTaken(item.id)"
            @swipe="store.toggleUnavailable(item.id)"
            @edit="editingId = item.id"
          />
        </ul>
      </section>
    </main>

    <div v-if="store.taken.length" class="bottom-bar">
      <button type="button" class="btn btn-primary btn-block" @click="finishOpen = true">{{ t('list.finish') }}</button>
    </div>

    <BottomSheet :open="menuOpen" :title="t('menu.title')" @close="menuOpen = false">
      <nav class="menu">
        <button type="button" class="menu-item" @click="menu(exporter.copyList)">
          <AppIcon name="copy" /> {{ t('menu.copyList') }}
        </button>
        <button type="button" class="menu-item" @click="menu(exporter.copyInstructions)">
          <AppIcon name="copy" /> {{ t('menu.copyInstructions') }}
        </button>
        <button type="button" class="menu-item" @click="menu(() => router.push('/sections'))">
          <AppIcon name="sections" /> {{ t('menu.sections') }}
        </button>
        <button type="button" class="menu-item" @click="menu(() => router.push('/history'))">
          <AppIcon name="history" /> {{ t('menu.history') }}
        </button>
        <button type="button" class="menu-item" @click="menu(() => router.push('/settings'))">
          <AppIcon name="settings" /> {{ t('menu.settings') }}
        </button>
      </nav>
    </BottomSheet>

    <EditSheet :item-id="editingId" @close="editingId = null" />
    <FinishSheet :open="finishOpen" @close="finishOpen = false" />
  </div>
</template>

<style scoped>
.header-import {
  min-height: 40px;
  padding: 0 14px;
}

.empty {
  padding: 24px 4px;
  text-align: center;
}

.empty h2 {
  margin: 0 0 6px;
  font-size: 1.15rem;
}

.empty .btn-row {
  justify-content: center;
}

.taken-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: var(--tap);
  margin-top: 12px;
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-weight: 600;
  cursor: pointer;
}

.flipped {
  transform: rotate(180deg);
}

.menu {
  display: flex;
  flex-direction: column;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 52px;
  padding: 0 4px;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.menu-item:last-child {
  border-bottom: 0;
}

.menu-item svg {
  color: var(--muted);
}
</style>
