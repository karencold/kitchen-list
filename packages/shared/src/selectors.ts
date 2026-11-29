import type { ListSection } from './format/types'
import type { Id, Item, Product, Section, State, Trip } from './model/schemas'
import { normalizeName } from './normalize'

// Pure read helpers shared by the UI and (in Phase 2) the server's MCP tools.

/** Plain code-unit order: deterministic in every runtime, unlike localeCompare. */
export function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function sortedSections(state: State): Section[] {
  return Object.values(state.sections).sort((a, b) => a.sort_order - b.sort_order || compareIds(a.id, b.id))
}

export function fallbackSection(state: State): Section | null {
  return Object.values(state.sections).find((section) => section.is_fallback) ?? null
}

/** List order inside a section: the order items were added (keeps the AI's order). */
export function compareItems(a: Item, b: Item): number {
  return compareIds(a.created_at, b.created_at) || compareIds(a.id, b.id)
}

/** On the current list: not deleted and not archived in a finished trip. */
export function isLive(state: State, item: Item): boolean {
  if (item.deleted_at !== null) return false
  if (item.trip_id === null) return true
  return state.trips[item.trip_id]?.finished_at === null
}

export function liveItems(state: State): Item[] {
  return Object.values(state.items).filter((item) => isLive(state, item))
}

/** Pending and unavailable items: what is still to buy. */
export function openItems(state: State): Item[] {
  return liveItems(state)
    .filter((item) => item.status !== 'taken')
    .sort(compareItems)
}

export interface ListGroup {
  section: Section
  items: Item[]
}

/** Open items grouped by their product's section, in the user's order. Empty sections are left out. */
export function listGroups(state: State): ListGroup[] {
  const bySection = new Map<Id, Item[]>()
  for (const item of openItems(state)) {
    const sectionId = state.products[item.product_id]?.section_id
    if (!sectionId) continue
    const items = bySection.get(sectionId) ?? []
    items.push(item)
    bySection.set(sectionId, items)
  }
  return sortedSections(state)
    .map((section) => ({ section, items: bySection.get(section.id) ?? [] }))
    .filter((group) => group.items.length > 0)
}

/** Taken items on the current trip, most recently taken first. */
export function takenItems(state: State): Item[] {
  return liveItems(state)
    .filter((item) => item.status === 'taken')
    .sort((a, b) => compareIds(b.taken_at ?? '', a.taken_at ?? '') || compareItems(a, b))
}

export function currentTrip(state: State): Trip | null {
  const open = Object.values(state.trips).filter((trip) => trip.finished_at === null)
  open.sort((a, b) => compareIds(b.started_at, a.started_at) || compareIds(a.id, b.id))
  return open[0] ?? null
}

export interface FinishSummary {
  taken: number
  unavailable: number
  pending: number
}

export function finishSummary(state: State): FinishSummary {
  const summary: FinishSummary = { taken: 0, unavailable: 0, pending: 0 }
  for (const item of liveItems(state)) summary[item.status] += 1
  return summary
}

export function finishedTrips(state: State): Trip[] {
  return Object.values(state.trips)
    .filter((trip) => trip.finished_at !== null)
    .sort((a, b) => compareIds(b.finished_at ?? '', a.finished_at ?? '') || compareIds(a.id, b.id))
}

/** Exact match on a product alias (SPEC §5 rule 4). */
export function productByName(state: State, name: string): Product | null {
  const key = normalizeName(name)
  if (!key) return null
  for (const alias of Object.values(state.aliases)) {
    if (alias.alias_norm === key) return state.products[alias.product_id] ?? null
  }
  return null
}

function byPopularity(a: Product, b: Product): number {
  return (
    b.use_count - a.use_count ||
    compareIds(b.last_used_at ?? '', a.last_used_at ?? '') ||
    a.name.localeCompare(b.name) ||
    compareIds(a.id, b.id)
  )
}

/** Autocomplete: prefix match on aliases, ranked by use_count (SPEC §6). */
export function searchProducts(state: State, query: string, limit = 6): Product[] {
  const key = normalizeName(query)
  if (!key) return []
  const found = new Map<Id, Product>()
  for (const alias of Object.values(state.aliases)) {
    if (!alias.alias_norm.startsWith(key)) continue
    const product = state.products[alias.product_id]
    if (product) found.set(product.id, product)
  }
  return [...found.values()].sort(byPopularity).slice(0, limit)
}

/** «Часто покупаю»: most-used products that aren't on the list right now. */
export function frequentProducts(state: State, limit = 8): Product[] {
  const onList = new Set(liveItems(state).map((item) => item.product_id))
  return Object.values(state.products)
    .filter((product) => product.use_count > 0 && !onList.has(product.id))
    .sort(byPopularity)
    .slice(0, limit)
}

/** The open item a new entry for this product merges into: the most recently added one. */
export function mergeTarget(state: State, productId: Id): Item | null {
  const candidates = openItems(state).filter((item) => item.product_id === productId)
  return candidates[candidates.length - 1] ?? null
}

/** «Скопировать список»: pending, plus unavailable with its keyword (SPEC §5). */
export function exportListSections(state: State): ListSection[] {
  return listGroups(state).map((group) => ({
    name: group.section.name,
    lines: group.items.map((item) => ({
      name: state.products[item.product_id]?.name ?? '',
      quantity: item.quantity,
      unit: item.unit,
      note: item.note,
      status: item.status,
    })),
  }))
}

/** «Скопировать итог» for a finished trip, from its snapshot. */
export function tripResultSections(trip: Trip): ListSection[] {
  const sections: ListSection[] = []
  for (const line of trip.lines ?? []) {
    let section = sections[sections.length - 1]
    if (!section || section.name !== line.section_name) {
      section = { name: line.section_name, lines: [] }
      sections.push(section)
    }
    section.lines.push({
      name: line.name,
      quantity: line.quantity,
      unit: line.unit,
      note: line.note,
      status: line.outcome,
    })
  }
  return sections
}
