import {
  EMPTY_STATE,
  applyOp,
  buildAiInstructions,
  createBackup,
  currentTrip,
  defaultSections,
  exportListSections,
  fallbackSection,
  finishSummary,
  finishedTrips,
  frequentProducts,
  invertImport,
  listGroups,
  parseItemLine,
  planAdd,
  planImport,
  resultTitle,
  searchProducts,
  serializeList,
  sortedSections,
  takenItems,
  tripResultSections,
  type AddPlan,
  type BaseUnit,
  type Id,
  type ImportOptions,
  type ImportPlan,
  type Locale,
  type Op,
  type OpDraft,
  type OpOf,
  type ParsedList,
  type State,
} from '@kitchen-list/shared'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { openKitchenDb, type KitchenDb } from '@/db/open'
import { commitOp, loadMeta, loadState, saveMeta } from '@/db/repo'
import type { DeviceMeta } from '@/db/schema'
import { detectLocale, getLocale, setLocale } from '@/i18n'
import { localDate } from '@/lib/dates'
import { newId, nowIso } from '@/lib/ids'

export type AddResult = { kind: AddPlan['kind']; name: string }

/**
 * The only writer of persisted list state (CLAUDE.md "One reducer"). Every
 * change becomes an op, goes through `applyOp`, and is written to IndexedDB
 * with the op in one transaction. State lives in memory, so export text can be
 * built synchronously inside a click handler (iOS clipboard and share need that).
 */
export const useListStore = defineStore('list', () => {
  const state = shallowRef<State>(EMPTY_STATE)
  const meta = ref<DeviceMeta | null>(null)
  const ready = ref(false)
  const saveError = ref<string | null>(null)
  let db: KitchenDb | null = null
  let queue: Promise<void> = Promise.resolve()

  // ---- Setup --------------------------------------------------------------

  async function init(options: { dbName?: string } = {}): Promise<void> {
    if (ready.value) return
    db = await openKitchenDb(options.dbName)
    const [loaded, storedMeta] = await Promise.all([loadState(db), loadMeta(db)])
    state.value = loaded
    meta.value = storedMeta ?? {
      device_id: newId(),
      locale: null,
      first_run_at: nowIso(),
      last_backup_at: null,
      backup_reminder_dismissed_at: null,
      install_snoozed_until: null,
      persist_requested: false,
    }
    if (!storedMeta) await saveMeta(db, meta.value)
    setLocale(meta.value.locale ?? detectLocale())
    if (Object.keys(loaded.sections).length === 0) {
      // First run: default sections in the detected language (SPEC §4).
      dispatch({ type: 'sections.seed', payload: { sections: defaultSections(getLocale(), newId) } })
    }
    ready.value = true
  }

  /** Resolves when every queued write has reached IndexedDB. */
  function flush(): Promise<void> {
    return queue
  }

  function dispatch<D extends OpDraft>(draft: D): OpOf<D['type']> {
    const op = { op_id: newId(), client_ts: nowIso(), ...draft } as unknown as OpOf<D['type']>
    const prev = state.value
    const next = applyOp(prev, op as Op)
    state.value = next
    const target = db
    if (target) {
      queue = queue
        .then(() => commitOp(target, prev, next, op as Op))
        .then(() => {
          saveError.value = null
        })
        .catch((error: unknown) => {
          console.error('Kitchen List: could not save', error)
          saveError.value = String(error)
        })
    }
    return op
  }

  async function updateMeta(patch: Partial<DeviceMeta>): Promise<void> {
    if (!meta.value) return
    meta.value = { ...meta.value, ...patch }
    if (db) await saveMeta(db, meta.value)
  }

  // ---- Reads ---------------------------------------------------------------

  const sections = computed(() => sortedSections(state.value))
  const fallback = computed(() => fallbackSection(state.value))
  const groups = computed(() => listGroups(state.value))
  const taken = computed(() => takenItems(state.value))
  const summary = computed(() => finishSummary(state.value))
  const trip = computed(() => currentTrip(state.value))
  const trips = computed(() => finishedTrips(state.value))
  const frequent = computed(() => frequentProducts(state.value))
  const isEmpty = computed(() => groups.value.length === 0 && taken.value.length === 0)

  function productName(productId: Id): string {
    return state.value.products[productId]?.name ?? ''
  }

  function search(query: string) {
    return searchProducts(state.value, query)
  }

  // ---- List actions --------------------------------------------------------

  function addIds() {
    return { item: newId(), product: newId(), alias: newId() }
  }

  /** The product's own name for feedback ("Eggs", not the typed "eggs"). */
  function planName(plan: AddPlan, typed: string): string {
    const productId =
      plan.kind === 'merge'
        ? state.value.items[plan.itemId]?.product_id
        : plan.kind === 'unchanged'
          ? plan.item.product_id
          : plan.kind === 'add' && !plan.draft.payload.product
            ? plan.draft.payload.item.product_id
            : undefined
    return (productId && state.value.products[productId]?.name) || typed
  }

  function runAdd(plan: AddPlan, typed: string): AddResult {
    const name = planName(plan, typed)
    if (plan.kind === 'add' || plan.kind === 'merge') dispatch(plan.draft)
    return { kind: plan.kind, name }
  }

  /** Free text from the add field, through parseItemLine (SPEC §6). */
  function addText(text: string): AddResult {
    const parsed = parseItemLine(text)
    if (!parsed) return { kind: 'invalid', name: '' }
    return runAdd(planAdd(state.value, { parsed, raw: text }, addIds()), parsed.name)
  }

  /** A picked product (autocomplete, chip, history), with an optional quantity typed alongside. */
  function addProduct(productId: Id, typed?: string): AddResult {
    const product = state.value.products[productId]
    if (!product) return { kind: 'invalid', name: '' }
    const parsed = (typed ? parseItemLine(typed) : null) ?? {
      name: product.name,
      quantity: null,
      unit: null,
      note: null,
      status: 'pending' as const,
    }
    const raw = typed ?? product.name
    return runAdd(planAdd(state.value, { parsed: { ...parsed, name: product.name }, raw, productId }, addIds()), product.name)
  }

  /** History re-add: the product if it still exists, otherwise the name as text. */
  function readd(productId: Id, name: string, quantity: number | null, unit: BaseUnit | null): AddResult {
    if (!state.value.products[productId]) return addText(name)
    const parsed = { name, quantity, unit: quantity === null ? null : unit, note: null, status: 'pending' as const }
    return runAdd(planAdd(state.value, { parsed, raw: name, productId }, addIds()), name)
  }

  function toggleTaken(itemId: Id): void {
    const item = state.value.items[itemId]
    if (!item) return
    if (item.status === 'taken') {
      dispatch({ type: 'item.set_status', payload: { id: itemId, status: 'pending' } })
    } else {
      dispatch({ type: 'item.set_status', payload: { id: itemId, status: 'taken', trip_id: trip.value?.id ?? newId() } })
    }
  }

  function toggleUnavailable(itemId: Id): void {
    const item = state.value.items[itemId]
    if (!item) return
    const status = item.status === 'unavailable' ? 'pending' : 'unavailable'
    dispatch({ type: 'item.set_status', payload: { id: itemId, status } })
  }

  function updateItem(itemId: Id, fields: { quantity: number | null; unit: BaseUnit | null; note: string | null }): void {
    dispatch({ type: 'item.update', payload: { id: itemId, ...fields } })
  }

  function setProductSection(productId: Id, sectionId: Id): void {
    dispatch({ type: 'product.update', payload: { id: productId, section_id: sectionId } })
  }

  function deleteItem(itemId: Id): void {
    dispatch({ type: 'item.delete', payload: { id: itemId } })
  }

  // ---- Import --------------------------------------------------------------

  function previewImport(parsed: ParsedList, options: ImportOptions): ImportPlan {
    return planImport(state.value, parsed, options, newId)
  }

  /** One op for the whole import, so it can be undone in one step (SPEC §5 rule 7). */
  function confirmImport(parsed: ParsedList, options: ImportOptions): { op: OpOf<'items.import'>; count: number } | null {
    const plan = planImport(state.value, parsed, options, newId)
    if (plan.isEmpty) return null
    const op = dispatch({ type: 'items.import', payload: plan.payload })
    return { op, count: plan.counts.new + plan.counts.add + plan.counts.merge }
  }

  function undoImport(op: OpOf<'items.import'>): void {
    dispatch({ type: 'items.import_undo', payload: invertImport(op) })
  }

  // ---- Trips ---------------------------------------------------------------

  function finishTrip(): Id | null {
    const open = trip.value
    if (!open) return null
    dispatch({ type: 'trip.finish', payload: { trip_id: open.id } })
    return open.id
  }

  // ---- Sections ------------------------------------------------------------

  function addSection(name: string): void {
    if (name.trim()) dispatch({ type: 'section.add', payload: { id: newId(), name } })
  }

  function renameSection(id: Id, name: string): void {
    if (name.trim()) dispatch({ type: 'section.rename', payload: { id, name } })
  }

  function reorderSections(ids: Id[]): void {
    dispatch({ type: 'sections.reorder', payload: { ids } })
  }

  function deleteSection(id: Id): void {
    dispatch({ type: 'section.delete', payload: { id } })
  }

  // ---- Export (synchronous on purpose) -------------------------------------

  function listText(locale: Locale = getLocale()): string {
    return serializeList(exportListSections(state.value), { locale })
  }

  function resultText(tripId: Id, locale: Locale = getLocale()): string {
    const finished = state.value.trips[tripId]
    if (!finished) return ''
    const title = resultTitle(locale, localDate(finished.finished_at ?? finished.started_at))
    return serializeList(tripResultSections(finished), { locale, title })
  }

  function instructionsText(locale: Locale = getLocale()): string {
    return buildAiInstructions({
      sections: sections.value.map((section) => section.name),
      fallback: fallback.value?.name ?? '',
      locale,
    })
  }

  // ---- Backup and device settings ------------------------------------------

  function backupJson(): string {
    return JSON.stringify(createBackup(state.value, nowIso()), null, 2)
  }

  async function markBackedUp(): Promise<void> {
    await updateMeta({ last_backup_at: nowIso(), backup_reminder_dismissed_at: null })
  }

  function restoreBackup(restored: State): void {
    dispatch({ type: 'state.replace', payload: { state: restored } })
  }

  async function setLanguage(locale: Locale): Promise<void> {
    setLocale(locale)
    await updateMeta({ locale })
  }

  return {
    state,
    meta,
    ready,
    saveError,
    init,
    flush,
    updateMeta,
    sections,
    fallback,
    groups,
    taken,
    summary,
    trip,
    trips,
    frequent,
    isEmpty,
    productName,
    search,
    addText,
    addProduct,
    readd,
    toggleTaken,
    toggleUnavailable,
    updateItem,
    setProductSection,
    deleteItem,
    previewImport,
    confirmImport,
    undoImport,
    finishTrip,
    addSection,
    renameSection,
    reorderSections,
    deleteSection,
    listText,
    resultText,
    instructionsText,
    backupJson,
    markBackedUp,
    restoreBackup,
    setLanguage,
  }
})
