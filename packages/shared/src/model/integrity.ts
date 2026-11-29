import type { State } from './schemas'

/**
 * Cross-entity checks that a schema can't express. An empty result means the
 * state is safe to persist (backup restore, Phase 2 snapshots, reducer tests).
 */
export function stateProblems(state: State): string[] {
  const problems: string[] = []

  for (const [collection, records] of Object.entries(state)) {
    for (const [key, record] of Object.entries(records as Record<string, { id: string }>)) {
      if (record.id !== key) problems.push(`${collection}: key ${key} holds id ${record.id}`)
    }
  }

  const fallbacks = Object.values(state.sections).filter((section) => section.is_fallback)
  if (Object.keys(state.sections).length > 0 && fallbacks.length !== 1) {
    problems.push(`sections: expected exactly one fallback, found ${fallbacks.length}`)
  }

  for (const product of Object.values(state.products)) {
    if (!state.sections[product.section_id]) {
      problems.push(`product ${product.id}: unknown section ${product.section_id}`)
    }
  }

  const seenAliases = new Map<string, string>()
  for (const alias of Object.values(state.aliases)) {
    if (!state.products[alias.product_id]) problems.push(`alias ${alias.id}: unknown product ${alias.product_id}`)
    const other = seenAliases.get(alias.alias_norm)
    if (other) problems.push(`alias ${alias.id}: "${alias.alias_norm}" already used by alias ${other}`)
    seenAliases.set(alias.alias_norm, alias.id)
  }

  for (const item of Object.values(state.items)) {
    if (!state.products[item.product_id]) problems.push(`item ${item.id}: unknown product ${item.product_id}`)
    if (item.trip_id !== null && !state.trips[item.trip_id]) {
      problems.push(`item ${item.id}: unknown trip ${item.trip_id}`)
    }
    if ((item.quantity === null) !== (item.unit === null)) {
      problems.push(`item ${item.id}: quantity and unit must both be set or both be empty`)
    }
    if (item.status === 'taken' && item.trip_id === null) problems.push(`item ${item.id}: taken without a trip`)
  }

  return problems
}
