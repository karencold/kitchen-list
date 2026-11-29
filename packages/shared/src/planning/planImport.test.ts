import { describe, expect, it } from 'vitest'
import { Harness } from '../../test/harness'
import { parseList } from '../format/parseList'
import { listGroups, sortedSections } from '../selectors'
import { planImport } from './planImport'

const groupsOf = (h: Harness) =>
  listGroups(h.state).map((g) => [
    g.section.name,
    g.items.map((i) => [h.state.products[i.product_id]?.name, i.quantity, i.unit, i.note, i.status]),
  ])

const preview = (h: Harness, text: string, includeChecked = false, excluded: number[] = []) =>
  planImport(h.state, parseList(text), { includeChecked, excludedLines: new Set(excluded) }, h.newId)

describe('planImport: sections (rules 3, 4)', () => {
  it('matches headings to existing sections by normalized name', () => {
    const h = new Harness().seed()
    h.import('## dairy  &  EGGS\n- [ ] Kefir\n## **Dairy & eggs!**\n- [ ] Milk 1 l\n## Produce\n- [ ] Tomatoes 500 g — ripe')
    expect(groupsOf(h)).toEqual([
      ['Produce', [['Tomatoes', 500, 'g', 'ripe', 'pending']]],
      [
        'Dairy & eggs',
        [
          ['Kefir', null, null, null, 'pending'],
          ['Milk', 1000, 'ml', null, 'pending'],
        ],
      ],
    ])
    expect(sortedSections(h.state)).toHaveLength(10)
  })

  it('creates an unknown section before the fallback when a new product lands in it', () => {
    const h = new Harness().seed()
    h.import('## Spices\n- [ ] Pepper')
    expect(sortedSections(h.state).map((s) => s.name).slice(-2)).toEqual(['Spices', 'Other'])
  })

  it('does not create a section that would stay empty (G8)', () => {
    const h = new Harness().seed()
    h.import('## Produce\n- [ ] Pepper')
    h.import('## Spices\n- [ ] pepper 2')
    expect(sortedSections(h.state).map((s) => s.name)).not.toContain('Spices')
  })

  it('keeps an existing product in its own section, whatever the heading says', () => {
    const h = new Harness().seed()
    h.import('## Produce\n- [ ] Pepper')
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Pepper').id, status: 'taken', trip_id: 't' } })
    h.dispatch({ type: 'trip.finish', payload: { trip_id: 't' } })
    h.import('## Pantry\n- [ ] Pepper')
    expect(groupsOf(h)).toEqual([['Produce', [['Pepper', null, null, null, 'pending']]]])
  })

  it('puts new products before any heading in the fallback', () => {
    const h = new Harness().seed()
    h.import('milk 1 l\n## Produce\n- [ ] Dill')
    expect(groupsOf(h).map((g) => g[0])).toEqual(['Produce', 'Other'])
  })
})

describe('planImport: merges (rule 5)', () => {
  it('sums the same base unit, adopts a quantity, and keeps an existing one', () => {
    const h = new Harness().seed()
    h.import('- [ ] Eggs 10\n- [ ] Milk\n- [ ] Flour 1 kg')
    h.import('- [ ] eggs 5\n- [ ] milk 1 l\n- [ ] flour')
    expect(groupsOf(h)).toEqual([
      [
        'Other',
        [
          ['Eggs', 15, 'pcs', null, 'pending'],
          ['Milk', 1000, 'ml', null, 'pending'],
          ['Flour', 1000, 'g', null, 'pending'],
        ],
      ],
    ])
  })

  it('appends the raw text when units differ', () => {
    const h = new Harness().seed()
    h.import('- [ ] Milk 1 l — fresh')
    h.import('- [ ] milk 2 pcs')
    expect(h.item('Milk')).toMatchObject({ quantity: 1000, unit: 'ml', note: 'fresh; milk 2 pcs' })
  })

  it('merges duplicates inside one paste', () => {
    const h = new Harness().seed()
    const { plan } = h.import('- [ ] Eggs 10\n- [ ] eggs 2\n- [ ] EGGS 3')
    expect(plan.counts).toMatchObject({ new: 1, merge: 2 })
    expect(h.item('Eggs').quantity).toBe(15)
  })

  it('merges into an unavailable item without changing its status', () => {
    const h = new Harness().seed()
    h.import('- [ ] Eggs 10')
    h.dispatch({ type: 'item.set_status', payload: { id: h.item('Eggs').id, status: 'unavailable' } })
    h.import('- [ ] eggs 2')
    expect(h.item('Eggs')).toMatchObject({ quantity: 12, status: 'unavailable' })
  })

  it('shows each merge in the preview, cumulatively (G10)', () => {
    const h = new Harness().seed()
    h.import('- [ ] Eggs 10')
    const plan = preview(h, '- [ ] eggs 5\n- [ ] eggs 1\n- [ ] Pepper')
    const rows = plan.groups.flatMap((g) => g.rows)
    expect(rows.map((r) => [r.name, r.action, r.before?.quantity, r.after?.quantity])).toEqual([
      ['eggs', 'merge', 10, 15],
      ['eggs', 'merge', 15, 16],
      ['Pepper', 'new', undefined, undefined],
    ])
    expect(plan.payload.merges).toEqual([
      { item_id: h.item('Eggs').id, before: { quantity: 10, unit: 'pcs', note: null }, after: { quantity: 16, unit: 'pcs', note: null } },
    ])
  })

  it('marks a line that adds nothing as unchanged', () => {
    const h = new Harness().seed()
    h.import('- [ ] Tarragon')
    const plan = preview(h, '- [ ] tarragon')
    expect(plan.counts.unchanged).toBe(1)
    expect(plan.isEmpty).toBe(true)
  })
})

describe('planImport: checked, excluded and statuses (rules 2, 6)', () => {
  it('skips checked lines by default and imports them as pending on request', () => {
    const h = new Harness().seed()
    const text = '- [x] Milk\n- [ ] Bread'
    expect(preview(h, text).counts).toMatchObject({ checked: 1, new: 1 })
    const plan = preview(h, text, true)
    expect(plan.counts).toMatchObject({ checked: 0, new: 2 })
    expect(plan.payload.items.map((i) => i.status)).toEqual(['pending', 'pending'])
  })

  it('leaves out rows the user switched off', () => {
    const h = new Harness().seed()
    const plan = preview(h, '- [ ] Milk\n- [ ] Here is your list', false, [2])
    expect(plan.payload.products.map((p) => p.name)).toEqual(['Milk'])
    expect(plan.counts.excluded).toBe(1)
  })

  it('keeps «not in store» lines unavailable (G17)', () => {
    const h = new Harness().seed()
    h.import('- [ ] Tomatoes 500 g — not in store')
    expect(h.item('Tomatoes').status).toBe('unavailable')
  })

  it('round-trips a result into an empty list: exactly the not-bought and unavailable items', () => {
    const h = new Harness().seed()
    h.import(`# Shopping result · 2026-11-29
## Dairy & eggs
- [x] Milk 1 l
- [x] Eggs 10 pcs
## Produce
- [ ] Tomatoes 500 g — not in store
- [ ] Tarragon`)
    expect(groupsOf(h)).toEqual([
      [
        'Produce',
        [
          ['Tomatoes', 500, 'g', null, 'unavailable'],
          ['Tarragon', null, null, null, 'pending'],
        ],
      ],
    ])
  })
})

describe('planImport: order', () => {
  it('keeps the pasted order within a section, whatever ids the client generates', () => {
    const h = new Harness().seed()
    // Ids that sort backwards: list order must not depend on them.
    let n = 1000
    const plan = planImport(
      h.state,
      parseList('## Produce\n- [ ] Tomatoes\n- [ ] Dill\n- [ ] Apples\n- [ ] Basil'),
      { includeChecked: false, excludedLines: new Set() },
      () => `z-${n--}`,
    )
    h.dispatch({ type: 'items.import', payload: plan.payload })
    const names = listGroups(h.state)[0]?.items.map((item) => h.state.products[item.product_id]?.name)
    expect(names).toEqual(['Tomatoes', 'Dill', 'Apples', 'Basil'])
  })
})

describe('planImport: preview groups', () => {
  it('orders groups like the final list, new sections before the fallback', () => {
    const h = new Harness().seed()
    const plan = preview(h, 'dill\n## Spices\n- [ ] Pepper\n## Produce\n- [ ] Tomatoes\n## Bakery\n- [x] Bread')
    expect(plan.groups.map((g) => [g.name, g.isNew, g.rows.map((r) => r.action)])).toEqual([
      ['Produce', false, ['new']],
      ['Bakery', false, ['checked']],
      ['Spices', true, ['new']],
      ['Other', false, ['new']],
    ])
  })

  it('is deterministic for the same input and id sequence', () => {
    const a = new Harness().seed()
    const b = new Harness().seed()
    const text = '## Spices\n- [ ] Pepper\n- [ ] Salt 1 kg'
    expect(preview(a, text)).toEqual(preview(b, text))
  })
})
