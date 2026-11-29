import type { ParsedList, SkippedLine } from '../format/types'
import type {
  Id,
  ItemFields,
  NewItem,
  NewProduct,
  OpOf,
  PayloadOf,
  ProductAlias,
  State,
} from '../model/schemas'
import { normalizeName } from '../normalize'
import { fallbackSection, mergeTarget, sortedSections } from '../selectors'
import type { BaseUnit } from '../units'
import { mergeFields } from './merge'

export interface ImportOptions {
  /** «импортировать и отмеченные». */
  includeChecked: boolean
  /** Rows the user switched off in the preview, by line number. */
  excludedLines: ReadonlySet<number>
}

/**
 * - `new`: a new product (and maybe a new section)
 * - `add`: a known product, not on the list yet
 * - `merge`: sums into (or annotates) an item already on the list or earlier in the paste
 * - `unchanged`: already on the list, nothing to add
 * - `excluded` / `checked`: not imported
 */
export type ImportAction = 'new' | 'add' | 'merge' | 'unchanged' | 'excluded' | 'checked'

export interface ImportRow {
  lineNo: number
  name: string
  quantity: number | null
  unit: BaseUnit | null
  note: string | null
  status: 'pending' | 'unavailable'
  checked: boolean
  action: ImportAction
  /** For `merge`: the target's fields before and after this row. */
  before?: ItemFields
  after?: ItemFields
}

export interface ImportGroup {
  /** Existing or newly created section id; null when the section would only be created by excluded rows. */
  sectionId: Id | null
  name: string
  isNew: boolean
  rows: ImportRow[]
}

export interface ImportPlan {
  groups: ImportGroup[]
  skipped: SkippedLine[]
  payload: PayloadOf<'items.import'>
  counts: Record<ImportAction, number>
  /** True when confirming would change nothing. */
  isEmpty: boolean
}

interface Target {
  sectionId: Id | null
  name: string
  isNew: boolean
}

/**
 * Resolves a parsed paste against the current state (SPEC §5 import rules 3–6).
 * Pure: the same inputs and id sequence give the same plan, so the preview and
 * the confirmed op agree.
 */
export function planImport(state: State, parsed: ParsedList, options: ImportOptions, newId: () => Id): ImportPlan {
  const fallback = fallbackSection(state)
  const sectionByKey = new Map<string, Id>()
  for (const section of sortedSections(state)) {
    const key = normalizeName(section.name)
    if (!sectionByKey.has(key)) sectionByKey.set(key, section.id)
  }
  const productByKey = new Map<string, Id>()
  for (const alias of Object.values(state.aliases)) productByKey.set(alias.alias_norm, alias.product_id)

  const newSections: Array<{ id: Id; name: string }> = []
  const newProducts: NewProduct[] = []
  const newAliases: ProductAlias[] = []
  const newItems: NewItem[] = []
  const merges = new Map<Id, { before: ItemFields; after: ItemFields }>()
  const productSection = new Map<Id, Id>()
  /** Where a product's next row merges: an existing item, or one created earlier in this paste. */
  const targetByProduct = new Map<Id, Id>()
  const newItemById = new Map<Id, NewItem>()

  const groups = new Map<string, ImportGroup>()
  const groupFor = (target: Target): ImportGroup => {
    const key = target.sectionId ?? `pending:${normalizeName(target.name)}`
    let group = groups.get(key)
    if (!group) {
      group = { sectionId: target.sectionId, name: target.name, isNew: target.isNew, rows: [] }
      groups.set(key, group)
    }
    return group
  }

  const existingSectionName = (id: Id): string =>
    state.sections[id]?.name ?? newSections.find((s) => s.id === id)?.name ?? ''

  for (const section of parsed.sections) {
    for (const item of section.items) {
      const key = normalizeName(item.name)
      const productId = productByKey.get(key)
      const row: ImportRow = {
        lineNo: item.lineNo,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        note: item.note,
        status: item.checked ? 'pending' : item.status,
        checked: item.checked,
        action: 'new',
      }

      // Where would this row land? A known product keeps its own section (rule 4).
      let target: Target
      const knownSectionId = productId ? (state.products[productId]?.section_id ?? productSection.get(productId)) : undefined
      if (knownSectionId) {
        target = { sectionId: knownSectionId, name: existingSectionName(knownSectionId), isNew: !state.sections[knownSectionId] }
      } else if (section.name === null || !fallback) {
        target = { sectionId: fallback?.id ?? null, name: fallback?.name ?? '', isNew: false }
      } else {
        const sectionId = sectionByKey.get(normalizeName(section.name))
        target = sectionId
          ? { sectionId, name: existingSectionName(sectionId), isNew: !state.sections[sectionId] }
          : { sectionId: null, name: section.name, isNew: true }
      }

      if (item.checked && !options.includeChecked) {
        groupFor(target).rows.push({ ...row, action: 'checked' })
        continue
      }
      if (options.excludedLines.has(item.lineNo)) {
        groupFor(target).rows.push({ ...row, action: 'excluded' })
        continue
      }

      const fields = { quantity: item.quantity, unit: item.unit, note: item.note }

      if (productId) {
        const targetItemId = targetByProduct.get(productId) ?? mergeTarget(state, productId)?.id
        if (targetItemId) {
          const created = newItemById.get(targetItemId)
          const existing = state.items[targetItemId]
          const before: ItemFields = created
            ? { quantity: created.quantity, unit: created.unit, note: created.note }
            : (merges.get(targetItemId)?.after ?? {
                quantity: existing?.quantity ?? null,
                unit: existing?.unit ?? null,
                note: existing?.note ?? null,
              })
          const after = mergeFields(before, { ...fields, raw: item.raw })
          targetByProduct.set(productId, targetItemId)
          if (!after) {
            groupFor(target).rows.push({ ...row, action: 'unchanged' })
            continue
          }
          if (created) {
            Object.assign(created, after)
          } else {
            const original = merges.get(targetItemId)?.before ?? before
            merges.set(targetItemId, { before: original, after })
          }
          groupFor(target).rows.push({ ...row, action: 'merge', before, after })
          continue
        }

        const newItem: NewItem = { id: newId(), product_id: productId, ...fields, status: row.status, added_via: 'import' }
        newItems.push(newItem)
        newItemById.set(newItem.id, newItem)
        targetByProduct.set(productId, newItem.id)
        groupFor(target).rows.push({ ...row, action: 'add' })
        continue
      }

      // A new product. Its section is created now, only because a new product lands in it (G8).
      let sectionId = target.sectionId
      if (sectionId === null) {
        sectionId = newId()
        newSections.push({ id: sectionId, name: target.name })
        sectionByKey.set(normalizeName(target.name), sectionId)
        const pending = groups.get(`pending:${normalizeName(target.name)}`)
        if (pending) {
          groups.delete(`pending:${normalizeName(target.name)}`)
          groups.set(sectionId, { ...pending, sectionId })
        }
        target = { ...target, sectionId }
      }

      const product: NewProduct = { id: newId(), name: item.name, section_id: sectionId, default_unit: item.unit }
      newProducts.push(product)
      newAliases.push({ id: newId(), product_id: product.id, alias_norm: key, source: 'import' })
      productByKey.set(key, product.id)
      productSection.set(product.id, sectionId)

      const newItem: NewItem = { id: newId(), product_id: product.id, ...fields, status: row.status, added_via: 'import' }
      newItems.push(newItem)
      newItemById.set(newItem.id, newItem)
      targetByProduct.set(product.id, newItem.id)
      groupFor(target).rows.push({ ...row, action: 'new' })
    }
  }

  const payload: PayloadOf<'items.import'> = {
    sections: newSections,
    products: newProducts,
    aliases: newAliases,
    items: newItems,
    merges: [...merges].map(([item_id, merge]) => ({ item_id, ...merge })),
  }

  const counts: Record<ImportAction, number> = { new: 0, add: 0, merge: 0, unchanged: 0, excluded: 0, checked: 0 }
  for (const group of groups.values()) for (const row of group.rows) counts[row.action] += 1

  return {
    groups: orderGroups(state, [...groups.values()]),
    skipped: parsed.skipped,
    payload,
    counts,
    isEmpty: payload.items.length === 0 && payload.merges.length === 0,
  }
}

/** Preview order = the final list order: existing sections, new ones just before the fallback. */
function orderGroups(state: State, groups: ImportGroup[]): ImportGroup[] {
  const order = sortedSections(state)
  const fallbackIndex = order.findIndex((section) => section.is_fallback)
  const rank = (group: ImportGroup): number => {
    const index = group.sectionId ? order.findIndex((section) => section.id === group.sectionId) : -1
    if (index !== -1) return index * 2
    // New sections sit between the last regular section and the fallback.
    return (fallbackIndex === -1 ? order.length : fallbackIndex) * 2 - 1
  }
  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => rank(a.group) - rank(b.group) || a.index - b.index)
    .map(({ group }) => group)
}

/** The inverse of a confirmed import, for the 10 s «Отменить» toast. */
export function invertImport(op: OpOf<'items.import'>): PayloadOf<'items.import_undo'> {
  return {
    import_op_id: op.op_id,
    item_ids: op.payload.items.map((item) => item.id),
    restores: op.payload.merges.map((merge) => ({ item_id: merge.item_id, ...merge.before })),
    product_ids: op.payload.products.map((product) => product.id),
    alias_ids: op.payload.aliases.map((alias) => alias.id),
    section_ids: op.payload.sections.map((section) => section.id),
  }
}
