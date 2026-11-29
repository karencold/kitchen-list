import { describe, expect, it } from 'vitest'
import { Harness } from '../../test/harness'
import { DEFAULT_SECTION_NAMES, defaultSections } from '../model/defaults'
import { EMPTY_STATE } from '../model/schemas'
import { currentTrip, finishSummary, listGroups, sortedSections, takenItems } from '../selectors'
import { applyOp } from './applyOp'

const names = (h: Harness) => sortedSections(h.state).map((s) => s.name)

describe('sections.seed', () => {
  it('seeds the default sections in the detected locale, with one fallback', () => {
    const h = new Harness().seed('ru')
    expect(names(h)).toEqual(DEFAULT_SECTION_NAMES.ru)
    expect(Object.values(h.state.sections).filter((s) => s.is_fallback).map((s) => s.name)).toEqual(['Другое'])
  })

  it('does nothing once sections exist', () => {
    const h = new Harness().seed()
    const before = h.state
    h.dispatch({ type: 'sections.seed', payload: { sections: defaultSections('ru', h.newId) } })
    expect(h.state).toBe(before)
  })
})

describe('section.add / rename / reorder / delete', () => {
  it('adds a section right before the fallback', () => {
    const h = new Harness().seed()
    h.dispatch({ type: 'section.add', payload: { id: 'spices', name: '  Spices ' } })
    expect(names(h).slice(-3)).toEqual(['Household', 'Spices', 'Other'])
    expect(sortedSections(h.state).map((s) => s.sort_order)).toEqual([...Array(11).keys()])
  })

  it('ignores a duplicate id', () => {
    const h = new Harness().seed()
    const before = h.state
    h.dispatch({ type: 'section.add', payload: { id: h.section('Bakery'), name: 'Again' } })
    expect(h.state).toBe(before)
  })

  it('renames, trimming, and ignores empty or unknown', () => {
    const h = new Harness().seed()
    h.dispatch({ type: 'section.rename', payload: { id: h.section('Bakery'), name: ' Bread ' } })
    expect(names(h)[1]).toBe('Bread')
    const before = h.state
    h.dispatch({ type: 'section.rename', payload: { id: 'nope', name: 'X' } })
    expect(h.state).toBe(before)
  })

  it('reorders by a full permutation, fallback included', () => {
    const h = new Harness().seed()
    const ids = sortedSections(h.state).map((s) => s.id)
    const reversed = [...ids].reverse()
    h.dispatch({ type: 'sections.reorder', payload: { ids: reversed } })
    expect(sortedSections(h.state).map((s) => s.id)).toEqual(reversed)

    const before = h.state
    h.dispatch({ type: 'sections.reorder', payload: { ids: ids.slice(1) } })
    h.dispatch({ type: 'sections.reorder', payload: { ids: [...ids.slice(1), ids[1] as string] } })
    expect(h.state).toBe(before)
  })

  it('deletes a section and moves its products to the fallback', () => {
    const h = new Harness().seed()
    h.import('## Bakery\n- [ ] Bread')
    h.dispatch({ type: 'section.delete', payload: { id: h.section('Bakery') } })
    expect(names(h)).not.toContain('Bakery')
    expect(h.state.products[h.product('Bread')]?.section_id).toBe(h.section('Other'))
  })

  it('refuses to delete the fallback', () => {
    const h = new Harness().seed()
    const before = h.state
    h.dispatch({ type: 'section.delete', payload: { id: h.section('Other') } })
    expect(h.state).toBe(before)
  })
})

describe('product.update', () => {
  it('moves a product to another section', () => {
    const h = new Harness().seed()
    h.add('Milk 1 l')
    h.dispatch({ type: 'product.update', payload: { id: h.product('Milk'), section_id: h.section('Dairy & eggs') } })
    expect(listGroups(h.state).map((g) => g.section.name)).toEqual(['Dairy & eggs'])
  })

  it('ignores an unknown section or product', () => {
    const h = new Harness().seed()
    h.add('Milk')
    const before = h.state
    h.dispatch({ type: 'product.update', payload: { id: h.product('Milk'), section_id: 'nope' } })
    h.dispatch({ type: 'product.update', payload: { id: 'nope', section_id: h.section('Bakery') } })
    expect(h.state).toBe(before)
  })
})

describe('item.add', () => {
  it('creates the product (fallback section), its alias and the item, timestamped by the op', () => {
    const h = new Harness().seed()
    h.add('Молоко 2л — для каши')
    const item = h.item('молоко')
    expect(item).toMatchObject({ quantity: 2000, unit: 'ml', note: 'для каши', status: 'pending', added_via: 'manual' })
    expect(item.created_at).toBe(h.log.at(-1)?.client_ts)
    expect(h.state.products[item.product_id]).toMatchObject({ name: 'Молоко', section_id: h.section('Other'), use_count: 0 })
    expect(Object.values(h.state.aliases).map((a) => a.alias_norm)).toEqual(['молоко'])
  })

  it('ignores an item for an unknown product', () => {
    const h = new Harness().seed()
    const before = h.state
    h.dispatch({
      type: 'item.add',
      payload: { item: { id: 'x', product_id: 'nope', quantity: null, unit: null, note: null, status: 'pending', added_via: 'manual' } },
    })
    expect(h.state).toBe(before)
  })
})

describe('item.update', () => {
  it('patches fields, clears the unit with the quantity, and trims the note', () => {
    const h = new Harness().seed()
    h.add('Milk 1 l')
    const id = h.item('Milk').id
    h.dispatch({ type: 'item.update', payload: { id, quantity: 1500.004, note: '  fresh ' } })
    expect(h.state.items[id]).toMatchObject({ quantity: 1500, unit: 'ml', note: 'fresh' })
    h.dispatch({ type: 'item.update', payload: { id, quantity: null, note: ' ' } })
    expect(h.state.items[id]).toMatchObject({ quantity: null, unit: null, note: null })
  })

  it('returns the same state when nothing changes', () => {
    const h = new Harness().seed()
    h.add('Milk 1 l')
    const before = h.state
    h.dispatch({ type: 'item.update', payload: { id: h.item('Milk').id, quantity: 1000 } })
    expect(h.state).toBe(before)
  })
})

describe('item.set_status', () => {
  it('creates the trip lazily on the first taken item and reuses it', () => {
    const h = new Harness().seed()
    h.add('Milk')
    h.add('Bread')
    expect(currentTrip(h.state)).toBeNull()
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Milk').id, status: 'taken', trip_id: 'trip-1' } })
    const trip = currentTrip(h.state)
    expect(trip).toMatchObject({ id: 'trip-1', finished_at: null })
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Bread').id, status: 'taken', trip_id: 'trip-1' } })
    expect(Object.keys(h.state.trips)).toEqual(['trip-1'])
    expect(takenItems(h.state).map((i) => h.state.products[i.product_id]?.name)).toEqual(['Bread', 'Milk'])
  })

  it('moves between pending, unavailable and taken, clearing the trip link when untaken', () => {
    const h = new Harness().seed()
    h.add('Milk')
    const id = h.item('Milk').id
    h.dispatch({ type: 'item.set_status', payload: { id, status: 'unavailable' } })
    expect(h.state.items[id]?.status).toBe('unavailable')
    h.dispatch({ type: 'item.set_status', payload: { id, status: 'taken', trip_id: 't' } })
    expect(h.state.items[id]).toMatchObject({ status: 'taken', trip_id: 't' })
    h.dispatch({ type: 'item.set_status', payload: { id, status: 'pending' } })
    expect(h.state.items[id]).toMatchObject({ status: 'pending', trip_id: null, taken_at: null })
  })

  it('ignores taken without a trip id', () => {
    const h = new Harness().seed()
    h.add('Milk')
    const before = h.state
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Milk').id, status: 'taken' } })
    expect(h.state).toBe(before)
  })
})

describe('item.delete', () => {
  it('soft-deletes, and the item leaves the list', () => {
    const h = new Harness().seed()
    h.add('Milk')
    const id = h.item('Milk').id
    h.dispatch({ type: 'item.delete', payload: { id } })
    expect(h.state.items[id]?.deleted_at).not.toBeNull()
    expect(listGroups(h.state)).toEqual([])
  })
})

describe('items.import and items.import_undo', () => {
  it('merges «яйца 5» onto «Яйца 10 шт» into «Яйца 15 шт» (SPEC §10)', () => {
    const h = new Harness().seed('ru')
    h.import('## Молочное и яйца\n- [ ] Яйца 10 шт')
    h.import('яйца 5')
    expect(h.item('Яйца')).toMatchObject({ quantity: 15, unit: 'pcs' })
    expect(Object.values(h.state.items).filter((i) => i.deleted_at === null)).toHaveLength(1)
  })

  it('undo restores the list exactly as it was', () => {
    const h = new Harness().seed()
    h.import('## Dairy & eggs\n- [ ] Eggs 10 pcs\n- [ ] Milk 1 l')
    const before = h.state
    const { op } = h.import('## Spices\n- [ ] Pepper\n## Dairy & eggs\n- [ ] eggs 5\n- [ ] Milk 2 kg')
    expect(op).not.toBeNull()
    h.undo(op!)
    const strip = (s: typeof before) => ({
      ...s,
      items: Object.fromEntries(Object.entries(s.items).map(([k, { updated_at: _, ...rest }]) => [k, rest])),
    })
    expect(strip(h.state)).toEqual(strip(before))
  })

  it('undo keeps a created product that another item uses by now', () => {
    const h = new Harness().seed()
    const { op } = h.import('## Spices\n- [ ] Pepper')
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Pepper').id, status: 'taken', trip_id: 't' } })
    h.add('Pepper 2')
    h.undo(op!)
    expect(h.item('Pepper')).toMatchObject({ quantity: 2 })
    expect(sortedSections(h.state).map((s) => s.name)).toContain('Spices')
  })

  it('undo removes imported items even after they were changed', () => {
    const h = new Harness().seed()
    const { op } = h.import('- [ ] Pepper')
    h.add('Pepper 2')
    h.undo(op!)
    expect(listGroups(h.state)).toEqual([])
    expect(h.state.products).toEqual({})
  })
})

describe('trip.finish', () => {
  function shop() {
    const h = new Harness().seed()
    h.import('## Dairy & eggs\n- [ ] Milk 1 l\n- [ ] Eggs 10 pcs\n## Produce\n- [ ] Tomatoes 500 g — ripe\n- [ ] Tarragon')
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Milk').id, status: 'taken', trip_id: 'trip' } })
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Eggs').id, status: 'taken', trip_id: 'trip' } })
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Tomatoes').id, status: 'unavailable' } })
    return h
  }

  it('snapshots the result in section order', () => {
    const h = shop()
    expect(finishSummary(h.state)).toEqual({ taken: 2, unavailable: 1, pending: 1 })
    h.dispatch({ type: 'trip.finish', payload: { trip_id: 'trip' } })
    expect(h.state.trips.trip?.lines?.map((l) => [l.section_name, l.name, l.outcome, l.note])).toEqual([
      ['Produce', 'Tomatoes', 'unavailable', 'ripe'],
      ['Produce', 'Tarragon', 'pending', null],
      ['Dairy & eggs', 'Milk', 'taken', null],
      ['Dairy & eggs', 'Eggs', 'taken', null],
    ])
  })

  it('archives taken items, returns unavailable to pending and counts usage', () => {
    const h = shop()
    h.dispatch({ type: 'trip.finish', payload: { trip_id: 'trip' } })
    expect(takenItems(h.state)).toEqual([])
    expect(currentTrip(h.state)).toBeNull()
    expect(listGroups(h.state).flatMap((g) => g.items.map((i) => [h.state.products[i.product_id]?.name, i.status]))).toEqual([
      ['Tomatoes', 'pending'],
      ['Tarragon', 'pending'],
    ])
    expect(h.state.products[h.product('Milk')]).toMatchObject({ use_count: 1, last_used_at: h.log.at(-1)?.client_ts })
    expect(h.state.products[h.product('Tomatoes')]?.use_count).toBe(0)
  })

  it('ignores a finished or unknown trip', () => {
    const h = shop()
    h.dispatch({ type: 'trip.finish', payload: { trip_id: 'trip' } })
    const before = h.state
    h.dispatch({ type: 'trip.finish', payload: { trip_id: 'trip' } })
    h.dispatch({ type: 'trip.finish', payload: { trip_id: 'nope' } })
    expect(h.state).toBe(before)
  })
})

describe('state.replace', () => {
  it('returns the given state', () => {
    const h = new Harness().seed()
    const other = new Harness().seed('ru').state
    h.dispatch({ type: 'state.replace', payload: { state: other } })
    expect(h.state).toBe(other)
  })
})

describe('applyOp is deterministic', () => {
  it('replaying the same op log from empty gives an identical state', () => {
    const h = new Harness().seed()
    h.import('## Dairy & eggs\n- [ ] Milk 1 l\n- [ ] Eggs 10\n## Spices\n- [ ] Pepper')
    h.add('eggs 2')
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Milk').id, status: 'taken', trip_id: 'trip' } })
    h.dispatch({ type: 'trip.finish', payload: { trip_id: 'trip' } })
    const replayed = h.log.reduce(applyOp, EMPTY_STATE)
    expect(replayed).toEqual(h.state)
  })
})
