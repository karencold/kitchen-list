import type { Id, Item, NewItem, NewProduct, Op, OpOf, Product, ProductAlias, Section, State, TripLine } from '../model/schemas'
import { compareItems, isLive, sortedSections } from '../selectors'
import { roundBase } from '../units'

/**
 * The one reducer (SPEC §2). Pure and deterministic: every id is in the payload
 * and every timestamp is `op.client_ts`. Ops that don't apply (unknown ids, the
 * fallback section, …) leave the state unchanged, so replaying an op log in
 * Phase 2 never throws. Unchanged collections keep their identity, which the
 * persistence layer uses to write only what changed.
 */
export function applyOp(state: State, op: Op): State {
  switch (op.type) {
    case 'sections.seed':
      return Object.keys(state.sections).length > 0 ? state : { ...state, sections: byId(op.payload.sections) }
    case 'section.add':
      return addSections(state, [op.payload])
    case 'section.rename':
      return renameSection(state, op)
    case 'sections.reorder':
      return reorderSections(state, op)
    case 'section.delete':
      return deleteSection(state, op)
    case 'product.update':
      return updateProduct(state, op)
    case 'item.add':
      return addItem(state, op)
    case 'item.update':
      return updateItem(state, op)
    case 'item.set_status':
      return setStatus(state, op)
    case 'item.delete':
      return deleteItem(state, op)
    case 'items.import':
      return importItems(state, op)
    case 'items.import_undo':
      return undoImport(state, op)
    case 'trip.finish':
      return finishTrip(state, op)
    case 'state.replace':
      return op.payload.state
  }
}

// ---- Sections ---------------------------------------------------------------

/** Rewrites sort_order from list position, reusing unchanged objects. */
function withOrder(list: readonly Section[]): Record<Id, Section> {
  const out: Record<Id, Section> = {}
  list.forEach((section, index) => {
    out[section.id] = section.sort_order === index ? section : { ...section, sort_order: index }
  })
  return out
}

/** New sections go right before the fallback, in the given order (SPEC §5 rule 3). */
function addSections(state: State, added: ReadonlyArray<{ id: Id; name: string }>): State {
  const fresh = added.filter((section) => !state.sections[section.id] && section.name.trim())
  if (fresh.length === 0) return state
  const list = sortedSections(state)
  const fallbackIndex = list.findIndex((section) => section.is_fallback)
  const at = fallbackIndex === -1 ? list.length : fallbackIndex
  list.splice(at, 0, ...fresh.map((s) => ({ id: s.id, name: s.name.trim(), sort_order: 0, is_fallback: false })))
  return { ...state, sections: withOrder(list) }
}

function renameSection(state: State, op: OpOf<'section.rename'>): State {
  const section = state.sections[op.payload.id]
  const name = op.payload.name.trim()
  if (!section || !name || section.name === name) return state
  return { ...state, sections: { ...state.sections, [section.id]: { ...section, name } } }
}

function reorderSections(state: State, op: OpOf<'sections.reorder'>): State {
  const ids = op.payload.ids
  const current = Object.keys(state.sections)
  const isPermutation =
    ids.length === current.length && new Set(ids).size === ids.length && ids.every((id) => state.sections[id])
  if (!isPermutation) return state
  return { ...state, sections: withOrder(ids.map((id) => state.sections[id] as Section)) }
}

/** Its products move to the fallback; the fallback itself can't be deleted (SPEC §6). */
function deleteSection(state: State, op: OpOf<'section.delete'>): State {
  const section = state.sections[op.payload.id]
  const fallback = Object.values(state.sections).find((s) => s.is_fallback)
  if (!section || section.is_fallback || !fallback) return state

  const products = mapValues(state.products, (product) =>
    product.section_id === section.id ? { ...product, section_id: fallback.id } : product,
  )
  const list = sortedSections(state).filter((s) => s.id !== section.id)
  return { ...state, sections: withOrder(list), products }
}

// ---- Products and items -----------------------------------------------------

function updateProduct(state: State, op: OpOf<'product.update'>): State {
  const product = state.products[op.payload.id]
  if (!product) return state
  const { section_id, default_unit } = op.payload
  if (section_id !== undefined && !state.sections[section_id]) return state

  const next: Product = {
    ...product,
    ...(section_id !== undefined ? { section_id } : {}),
    ...(default_unit !== undefined ? { default_unit } : {}),
  }
  if (next.section_id === product.section_id && next.default_unit === product.default_unit) return state
  return { ...state, products: { ...state.products, [product.id]: next } }
}

function newProduct(product: NewProduct): Product {
  return { ...product, name: product.name.trim(), use_count: 0, last_used_at: null }
}

function newItem(item: NewItem, ts: string): Item {
  const quantity = item.quantity === null ? null : roundBase(item.quantity)
  return {
    ...item,
    quantity,
    unit: quantity === null ? null : (item.unit ?? 'pcs'),
    taken_at: null,
    trip_id: null,
    deleted_at: null,
    created_at: ts,
    updated_at: ts,
  }
}

/** Adds aliases whose normalized name is still free (alias_norm is unique). */
function addAliases(aliases: Record<Id, ProductAlias>, added: readonly ProductAlias[]): Record<Id, ProductAlias> {
  const taken = new Set(Object.values(aliases).map((alias) => alias.alias_norm))
  let out = aliases
  for (const alias of added) {
    if (taken.has(alias.alias_norm) || aliases[alias.id]) continue
    if (out === aliases) out = { ...aliases }
    out[alias.id] = alias
    taken.add(alias.alias_norm)
  }
  return out
}

function addItem(state: State, op: OpOf<'item.add'>): State {
  const { item, product, alias } = op.payload
  if (state.items[item.id]) return state

  let products = state.products
  if (product && !products[product.id]) {
    if (!state.sections[product.section_id]) return state
    products = { ...products, [product.id]: newProduct(product) }
  }
  if (!products[item.product_id]) return state

  const aliases = alias && products[alias.product_id] ? addAliases(state.aliases, [alias]) : state.aliases
  return { ...state, products, aliases, items: { ...state.items, [item.id]: newItem(item, op.client_ts) } }
}

function updateItem(state: State, op: OpOf<'item.update'>): State {
  const item = state.items[op.payload.id]
  if (!item || item.deleted_at !== null) return state

  let quantity = op.payload.quantity === undefined ? item.quantity : op.payload.quantity
  quantity = quantity === null ? null : roundBase(quantity)
  let unit = op.payload.unit === undefined ? item.unit : op.payload.unit
  if (quantity === null) unit = null
  else unit ??= 'pcs'
  const noteText = op.payload.note === undefined ? item.note : op.payload.note
  const note = noteText?.trim() ? noteText.trim() : null

  if (quantity === item.quantity && unit === item.unit && note === item.note) return state
  const next: Item = { ...item, quantity, unit, note, updated_at: op.client_ts }
  return { ...state, items: { ...state.items, [item.id]: next } }
}

/** `taken` needs a trip; the trip is created lazily on the first taken item (SPEC §4). */
function setStatus(state: State, op: OpOf<'item.set_status'>): State {
  const item = state.items[op.payload.id]
  if (!item || !isLive(state, item)) return state
  const { status, trip_id } = op.payload
  const ts = op.client_ts

  if (status === 'taken') {
    if (!trip_id) return state
    const trip = state.trips[trip_id]
    if (trip && trip.finished_at !== null) return state
    const trips = trip ? state.trips : { ...state.trips, [trip_id]: { id: trip_id, started_at: ts, finished_at: null, lines: null } }
    const next: Item = { ...item, status, taken_at: ts, trip_id, updated_at: ts }
    return { ...state, trips, items: { ...state.items, [item.id]: next } }
  }

  if (item.status === status) return state
  const next: Item = { ...item, status, taken_at: null, trip_id: null, updated_at: ts }
  return { ...state, items: { ...state.items, [item.id]: next } }
}

function deleteItem(state: State, op: OpOf<'item.delete'>): State {
  const item = state.items[op.payload.id]
  if (!item || item.deleted_at !== null) return state
  const next: Item = { ...item, deleted_at: op.client_ts, updated_at: op.client_ts }
  return { ...state, items: { ...state.items, [item.id]: next } }
}

// ---- Import -----------------------------------------------------------------

function importItems(state: State, op: OpOf<'items.import'>): State {
  const { payload } = op
  let next = addSections(state, payload.sections)

  const products = { ...next.products }
  for (const product of payload.products) {
    if (!products[product.id] && next.sections[product.section_id]) products[product.id] = newProduct(product)
  }

  // Items in one import share the op's timestamp; +n ms per item keeps the pasted
  // order (list order is created_at, then id, and ids are random UUIDs).
  const items = { ...next.items }
  payload.items.forEach((item, index) => {
    if (!items[item.id] && products[item.product_id]) items[item.id] = newItem(item, offsetTimestamp(op.client_ts, index))
  })
  for (const merge of payload.merges) {
    const item = items[merge.item_id]
    if (!item || item.deleted_at !== null) continue
    const quantity = merge.after.quantity === null ? null : roundBase(merge.after.quantity)
    items[item.id] = {
      ...item,
      quantity,
      unit: quantity === null ? null : (merge.after.unit ?? 'pcs'),
      note: merge.after.note,
      updated_at: op.client_ts,
    }
  }

  const aliases = addAliases(next.aliases, payload.aliases.filter((alias) => products[alias.product_id]))
  next = { ...next, products, aliases, items }
  return next
}

/**
 * Undo within the 10 s toast (SPEC §5 rule 7). The imported items are removed
 * outright (they only existed for seconds), merges get their `before` values back,
 * and products, aliases and sections created by the import go too, unless
 * something else uses them by now.
 */
function undoImport(state: State, op: OpOf<'items.import_undo'>): State {
  const { payload } = op
  const items = { ...state.items }
  for (const id of payload.item_ids) delete items[id]
  for (const restore of payload.restores) {
    const item = items[restore.item_id]
    if (!item) continue
    items[item.id] = {
      ...item,
      quantity: restore.quantity,
      unit: restore.unit,
      note: restore.note,
      updated_at: op.client_ts,
    }
  }

  const usedProducts = new Set(Object.values(items).map((item) => item.product_id))
  const products = { ...state.products }
  for (const id of payload.product_ids) if (!usedProducts.has(id)) delete products[id]

  const aliases = { ...state.aliases }
  for (const id of payload.alias_ids) {
    const alias = aliases[id]
    if (alias && !products[alias.product_id]) delete aliases[id]
  }

  const usedSections = new Set(Object.values(products).map((product) => product.section_id))
  const removable = new Set(payload.section_ids.filter((id) => !usedSections.has(id) && !state.sections[id]?.is_fallback))
  const sections =
    removable.size > 0 ? withOrder(sortedSections(state).filter((s) => !removable.has(s.id))) : state.sections

  return { ...state, sections, products, aliases, items }
}

// ---- Trips ------------------------------------------------------------------

/**
 * Finish (SPEC §6): snapshot the result into `trip.lines`, archive taken items
 * with the trip, return unavailable items to pending, and count usage.
 */
function finishTrip(state: State, op: OpOf<'trip.finish'>): State {
  const trip = state.trips[op.payload.trip_id]
  if (!trip || trip.finished_at !== null) return state
  const ts = op.client_ts

  const open = Object.values(state.items).filter(
    (item) => item.deleted_at === null && (item.trip_id === null || item.trip_id === trip.id),
  )
  const lines: TripLine[] = []
  for (const section of sortedSections(state)) {
    const inSection = open
      .filter((item) => state.products[item.product_id]?.section_id === section.id)
      .sort(compareItems)
    for (const item of inSection) {
      const product = state.products[item.product_id]
      if (!product) continue
      lines.push({
        product_id: product.id,
        name: product.name,
        section_name: section.name,
        quantity: item.quantity,
        unit: item.unit,
        note: item.note,
        outcome: item.status === 'taken' && item.trip_id === trip.id ? 'taken' : item.status === 'unavailable' ? 'unavailable' : 'pending',
      })
    }
  }

  const items = { ...state.items }
  const products = { ...state.products }
  for (const item of open) {
    if (item.status === 'unavailable') {
      items[item.id] = { ...item, status: 'pending', updated_at: ts }
    } else if (item.status === 'taken' && item.trip_id === trip.id) {
      const product = products[item.product_id]
      if (product) products[product.id] = { ...product, use_count: product.use_count + 1, last_used_at: ts }
    }
  }

  return {
    ...state,
    items,
    products,
    trips: { ...state.trips, [trip.id]: { ...trip, finished_at: ts, lines } },
  }
}

// ---- Helpers ----------------------------------------------------------------

/** Deterministic: the same op always gives the same timestamps. */
function offsetTimestamp(ts: string, ms: number): string {
  return ms === 0 ? ts : new Date(Date.parse(ts) + ms).toISOString()
}

function byId<T extends { id: Id }>(list: readonly T[]): Record<Id, T> {
  const out: Record<Id, T> = {}
  for (const entry of list) out[entry.id] = entry
  return out
}

/** Maps a record, keeping its identity when no value changes. */
function mapValues<T>(record: Record<Id, T>, map: (value: T) => T): Record<Id, T> {
  let out: Record<Id, T> | null = null
  for (const [key, value] of Object.entries(record)) {
    const mapped = map(value)
    if (mapped !== value) {
      out ??= { ...record }
      out[key] = mapped
    }
  }
  return out ?? record
}
