import type { ParsedItemLine } from '../format/parseItemLine'
import type { Id, Item, ItemFields, PayloadOf, State } from '../model/schemas'
import { normalizeName } from '../normalize'
import { fallbackSection, mergeTarget, productByName } from '../selectors'
import { mergeFields } from './merge'

export interface AddInput {
  parsed: ParsedItemLine
  /** The text as typed, for a merge note. */
  raw: string
  /** Set when the user picked a product (autocomplete, chip, history). */
  productId?: Id
}

export interface AddIds {
  item: Id
  product: Id
  alias: Id
}

export type AddPlan =
  | { kind: 'add'; draft: { type: 'item.add'; payload: PayloadOf<'item.add'> } }
  | { kind: 'merge'; itemId: Id; before: ItemFields; after: ItemFields; draft: { type: 'item.update'; payload: PayloadOf<'item.update'> } }
  | { kind: 'unchanged'; item: Item }
  | { kind: 'invalid' }

/**
 * Manual add (SPEC §6). A known product merges into its open item by the
 * import rules; a new product goes to the fallback section.
 */
export function planAdd(state: State, input: AddInput, ids: AddIds): AddPlan {
  const { parsed } = input
  const product = input.productId ? (state.products[input.productId] ?? null) : productByName(state, parsed.name)
  const incoming = { quantity: parsed.quantity, unit: parsed.unit, note: parsed.note }

  if (product) {
    const target = mergeTarget(state, product.id)
    if (target) {
      const before: ItemFields = { quantity: target.quantity, unit: target.unit, note: target.note }
      const after = mergeFields(before, { ...incoming, raw: input.raw })
      if (!after) return { kind: 'unchanged', item: target }
      return {
        kind: 'merge',
        itemId: target.id,
        before,
        after,
        draft: { type: 'item.update', payload: { id: target.id, ...after } },
      }
    }
    return {
      kind: 'add',
      draft: {
        type: 'item.add',
        payload: { item: { id: ids.item, product_id: product.id, ...incoming, status: parsed.status, added_via: 'manual' } },
      },
    }
  }

  const fallback = fallbackSection(state)
  const aliasNorm = normalizeName(parsed.name)
  if (!fallback || !aliasNorm) return { kind: 'invalid' }
  return {
    kind: 'add',
    draft: {
      type: 'item.add',
      payload: {
        item: { id: ids.item, product_id: ids.product, ...incoming, status: parsed.status, added_via: 'manual' },
        product: { id: ids.product, name: parsed.name, section_id: fallback.id, default_unit: parsed.unit },
        alias: { id: ids.alias, product_id: ids.product, alias_norm: aliasNorm, source: 'manual' },
      },
    },
  }
}
