import { describe, expect, it } from 'vitest'
import { Harness } from '../../test/harness'
import { parseItemLine } from '../format/parseItemLine'
import { mergeFields } from './merge'
import { planAdd } from './planAdd'

describe('mergeFields (SPEC §5 rule 5)', () => {
  const raw = 'raw text'
  it.each([
    [{ quantity: null, unit: null, note: null }, { quantity: 5, unit: 'pcs' }, { quantity: 5, unit: 'pcs', note: null }],
    [{ quantity: 10, unit: 'pcs', note: 'x' }, { quantity: 5, unit: 'pcs' }, { quantity: 15, unit: 'pcs', note: 'x' }],
    [{ quantity: 0.1, unit: 'ml', note: null }, { quantity: 0.2, unit: 'ml' }, { quantity: 0.3, unit: 'ml', note: null }],
    [{ quantity: 1000, unit: 'ml', note: null }, { quantity: 2, unit: 'pcs' }, { quantity: 1000, unit: 'ml', note: 'raw text' }],
    [{ quantity: 1000, unit: 'ml', note: 'a' }, { quantity: 2, unit: 'pcs' }, { quantity: 1000, unit: 'ml', note: 'a; raw text' }],
  ] as const)('%j + %j → %j', (existing, incoming, expected) => {
    expect(mergeFields(existing, { ...incoming, note: null, raw })).toEqual(expected)
  })

  it('returns null when the incoming line has no quantity', () => {
    expect(mergeFields({ quantity: 10, unit: 'pcs', note: null }, { quantity: null, unit: null, note: null, raw })).toBeNull()
    expect(mergeFields({ quantity: null, unit: null, note: null }, { quantity: null, unit: null, note: 'n', raw })).toBeNull()
  })
})

describe('planAdd', () => {
  const ids = { item: 'i', product: 'p', alias: 'a' }

  it('creates a new product in the fallback section', () => {
    const h = new Harness().seed()
    const plan = planAdd(h.state, { parsed: parseItemLine('Dill')!, raw: 'Dill' }, ids)
    expect(plan.kind).toBe('add')
    if (plan.kind !== 'add') return
    expect(plan.draft.payload.product).toMatchObject({ name: 'Dill', section_id: h.section('Other') })
    expect(plan.draft.payload.alias).toMatchObject({ alias_norm: 'dill', source: 'manual' })
  })

  it('merges into the open item of a known product', () => {
    const h = new Harness().seed()
    h.add('Eggs 10')
    const plan = planAdd(h.state, { parsed: parseItemLine('eggs 2')!, raw: 'eggs 2' }, ids)
    expect(plan).toMatchObject({ kind: 'merge', before: { quantity: 10 }, after: { quantity: 12 } })
  })

  it('reports unchanged when there is nothing to add', () => {
    const h = new Harness().seed()
    h.add('Eggs 10')
    expect(planAdd(h.state, { parsed: parseItemLine('eggs')!, raw: 'eggs' }, ids).kind).toBe('unchanged')
  })

  it('adds a new item for a known product that is not on the list', () => {
    const h = new Harness().seed()
    h.add('Eggs')
    h.dispatch({ type: 'item.delete', payload: { id: h.item('Eggs').id } })
    const plan = planAdd(h.state, { parsed: parseItemLine('Eggs 6')!, raw: 'Eggs 6', productId: h.product('Eggs') }, ids)
    expect(plan.kind).toBe('add')
    if (plan.kind === 'add') expect(plan.draft.payload.product).toBeUndefined()
  })

  it('is invalid without sections', () => {
    const h = new Harness()
    expect(planAdd(h.state, { parsed: parseItemLine('Dill')!, raw: 'Dill' }, ids).kind).toBe('invalid')
  })
})
