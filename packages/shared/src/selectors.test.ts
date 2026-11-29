import { describe, expect, it } from 'vitest'
import { Harness } from '../test/harness'
import { parseList } from './format/parseList'
import { resultTitle, serializeList } from './format/serializeList'
import { exportListSections, frequentProducts, searchProducts, tripResultSections } from './selectors'

function finishTrip(h: Harness, names: string[], tripId: string) {
  for (const name of names) {
    h.dispatch({ type: 'item.set_status', payload: { id: h.item(name).id, status: 'taken', trip_id: tripId } })
  }
  h.dispatch({ type: 'trip.finish', payload: { trip_id: tripId } })
}

describe('searchProducts', () => {
  it('prefix-matches aliases and ranks by use_count', () => {
    const h = new Harness().seed()
    h.import('- [ ] Milk\n- [ ] Millet\n- [ ] Mint\n- [ ] Bread')
    finishTrip(h, ['Millet'], 't1')
    h.import('- [ ] Millet')
    finishTrip(h, ['Millet'], 't2')
    expect(searchProducts(h.state, 'mil').map((p) => p.name)).toEqual(['Millet', 'Milk'])
    expect(searchProducts(h.state, 'Ё')).toEqual([])
    expect(searchProducts(h.state, '')).toEqual([])
  })
})

describe('frequentProducts', () => {
  it('lists used products that are not on the list, most used first', () => {
    const h = new Harness().seed()
    h.import('- [ ] Milk\n- [ ] Bread\n- [ ] Eggs')
    finishTrip(h, ['Milk', 'Bread'], 't1')
    h.import('- [ ] Milk')
    finishTrip(h, ['Milk'], 't2')
    h.import('- [ ] Bread')
    expect(frequentProducts(h.state).map((p) => p.name)).toEqual(['Milk'])
  })
})

describe('export', () => {
  it('copies the current list: pending plus unavailable with its keyword', () => {
    const h = new Harness().seed()
    h.import('## Produce\n- [ ] Tomatoes 500 g\n## Dairy & eggs\n- [ ] Milk 1 l\n- [ ] Eggs 10')
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Tomatoes').id, status: 'unavailable' } })
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Eggs').id, status: 'taken', trip_id: 't' } })
    expect(serializeList(exportListSections(h.state), { locale: 'en' })).toBe(
      '## Produce\n- [ ] Tomatoes 500 g — not in store\n## Dairy & eggs\n- [ ] Milk 1 l',
    )
  })

  it('copies a finished trip result that re-imports to the same lines', () => {
    const h = new Harness().seed()
    h.import('## Dairy & eggs\n- [ ] Milk 1 l\n- [ ] Eggs 10 pcs\n## Produce\n- [ ] Tomatoes 500 g\n- [ ] Tarragon')
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Tomatoes').id, status: 'unavailable' } })
    finishTrip(h, ['Milk', 'Eggs'], 'trip')
    const trip = h.state.trips.trip!
    const text = serializeList(tripResultSections(trip), { locale: 'en', title: resultTitle('en', '2026-11-29') })
    expect(text).toBe(`# Shopping result · 2026-11-29
## Produce
- [ ] Tomatoes 500 g — not in store
- [ ] Tarragon
## Dairy & eggs
- [x] Milk 1 l
- [x] Eggs 10 pcs`)
    expect(parseList(text).skipped).toEqual([])
  })
})
