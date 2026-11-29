import { describe, expect, it } from 'vitest'
import { parseList } from './parseList'
import type { ParsedList } from './types'

/** Compact view: [section, [name, quantity, unit, note, status, checked][]][]. */
function shape(list: ParsedList) {
  return list.sections.map((section) => [
    section.name,
    section.items.map((item) => [item.name, item.quantity, item.unit, item.note, item.status, item.checked]),
  ])
}

describe('parseList: SPEC §5 examples', () => {
  it('imports the "AI → app" example as 3 items in 2 sections', () => {
    const list = parseList(`## Dairy & eggs
- [ ] Milk 1 l
- [ ] Eggs 10 pcs
## Produce
- [ ] Tomatoes 500 g — ripe, for salad`)
    expect(list.skipped).toEqual([])
    expect(list.title).toBeNull()
    expect(shape(list)).toEqual([
      [
        'Dairy & eggs',
        [
          ['Milk', 1000, 'ml', null, 'pending', false],
          ['Eggs', 10, 'pcs', null, 'pending', false],
        ],
      ],
      ['Produce', [['Tomatoes', 500, 'g', 'ripe, for salad', 'pending', false]]],
    ])
  })

  it('reads the "app → AI" result: title, bought, unavailable and not bought', () => {
    const list = parseList(`# Shopping result · 2026-11-29
## Dairy & eggs
- [x] Milk 1 l
- [x] Eggs 10 pcs
## Produce
- [ ] Tomatoes 500 g — not in store
- [ ] Tarragon`)
    expect(list.title).toBe('Shopping result · 2026-11-29')
    expect(shape(list)).toEqual([
      [
        'Dairy & eggs',
        [
          ['Milk', 1000, 'ml', null, 'pending', true],
          ['Eggs', 10, 'pcs', null, 'pending', true],
        ],
      ],
      [
        'Produce',
        [
          ['Tomatoes', 500, 'g', null, 'unavailable', false],
          ['Tarragon', null, null, null, 'pending', false],
        ],
      ],
    ])
  })
})

describe('parseList: SPEC §10 messy input', () => {
  it('parses a list with no headings, mixed markers and both languages', () => {
    const list = parseList(`* молоко 2л
1. eggs 10
**Овощи:**
сыр (тильзитер) 300г
✅ хлеб
0,5 л сливки`)
    expect(list.skipped).toEqual([])
    expect(shape(list)).toEqual([
      [
        null,
        [
          ['молоко', 2000, 'ml', null, 'pending', false],
          ['eggs', 10, 'pcs', null, 'pending', false],
        ],
      ],
      [
        'Овощи',
        [
          ['сыр', 300, 'g', 'тильзитер', 'pending', false],
          ['хлеб', null, null, null, 'pending', true],
          ['сливки', 500, 'ml', null, 'pending', false],
        ],
      ],
    ])
  })
})

describe('parseList: sections', () => {
  it('accepts ##, ### and deeper headings, bold lines and colon lines', () => {
    const list = parseList(`## Dairy
milk
### Bakery
bread
#### Frozen
peas
**Drinks**
water
__Snacks:__
chips
Household:
soap`)
    expect(list.sections.map((s) => s.name)).toEqual([
      'Dairy',
      'Bakery',
      'Frozen',
      'Drinks',
      'Snacks',
      'Household',
    ])
  })

  it('cleans bold and a trailing colon inside headings', () => {
    expect(parseList('## **Dairy:**\nmilk').sections[0]?.name).toBe('Dairy')
  })

  it('treats # as a section unless the next line is a heading', () => {
    expect(parseList('# Dairy\nmilk').sections[0]?.name).toBe('Dairy')
    const titled = parseList('# Weekly list\n\n## Dairy\nmilk')
    expect(titled.title).toBe('Weekly list')
    expect(titled.sections.map((s) => s.name)).toEqual(['Dairy'])
    expect(parseList('# Weekly list\n**Dairy**\nmilk').title).toBe('Weekly list')
  })

  it('recognizes result titles in both languages at any level', () => {
    expect(parseList('# Итог покупок · 2026-11-29\n- [x] хлеб').title).toBe('Итог покупок · 2026-11-29')
    expect(parseList('## Shopping result\n- [ ] milk').sections.map((s) => s.name)).toEqual([null])
  })

  it('applies the bold and colon rules only to unmarked lines (G7)', () => {
    const list = parseList('- [ ] Dairy:\n- **Bold item**')
    expect(shape(list)).toEqual([
      [
        null,
        [
          ['Dairy', null, null, null, 'pending', false],
          ['**Bold item**', null, null, null, 'pending', false],
        ],
      ],
    ])
  })

  it('treats a colon line with a quantity as an item', () => {
    expect(shape(parseList('Milk 1 l:'))).toEqual([[null, [['Milk', 1000, 'ml', null, 'pending', false]]]])
  })

  it('keeps repeated headings as separate sections and ignores empty ones', () => {
    const list = parseList('## Dairy\nmilk\n##\n## Dairy\nkefir')
    expect(list.sections.map((s) => [s.name, s.items.length])).toEqual([
      ['Dairy', 1],
      ['Dairy', 1],
    ])
  })
})

describe('parseList: items and markers', () => {
  it('reads every marker kind', () => {
    const list = parseList(`- a
* b
• c
+ d
1. e
2) f
- [ ] g
- [x] h
- [X] i
[ ] j
[x] k
-[ ] l
✅ m
☑️ n
✔ o
⬜ p
☐ q
r`)
    expect(list.sections[0]?.items.map((i) => [i.name, i.checked])).toEqual([
      ['a', false],
      ['b', false],
      ['c', false],
      ['d', false],
      ['e', false],
      ['f', false],
      ['g', false],
      ['h', true],
      ['i', true],
      ['j', false],
      ['k', true],
      ['l', false],
      ['m', true],
      ['n', true],
      ['o', true],
      ['p', false],
      ['q', false],
      ['r', false],
    ])
  })

  it('does not take a decimal for a numbered marker', () => {
    expect(shape(parseList('1.5 kg flour'))).toEqual([[null, [['flour', 1500, 'g', null, 'pending', false]]]])
  })

  it('keeps the raw text and line number of each item', () => {
    const item = parseList('\n- [ ] Яйца 2-3 шт')?.sections[0]?.items[0]
    expect(item).toMatchObject({ raw: 'Яйца 2-3 шт', lineNo: 2 })
  })
})

describe('parseList: ignored and skipped lines (G11)', () => {
  it('ignores blank lines, rules and fence lines, but parses inside fences', () => {
    const list = parseList('```markdown\n## Dairy\n- [ ] milk\n\n---\n***\n```')
    expect(list.skipped).toEqual([])
    expect(shape(list)).toEqual([['Dairy', [['milk', null, null, null, 'pending', false]]]])
  })

  it('lists too-long and nameless lines as skipped, with line numbers', () => {
    const long = `- [ ] ${'x'.repeat(130)}`
    const list = parseList(`## Dairy\n${long}\n- [ ] 500 g\n—\n- [ ]\nmilk`)
    expect(list.skipped).toEqual([
      { lineNo: 2, text: long, reason: 'too_long' },
      { lineNo: 3, text: '500 g', reason: 'no_name' },
      { lineNo: 4, text: '—', reason: 'no_name' },
      { lineNo: 5, text: '', reason: 'no_name' },
    ])
    expect(shape(list)).toEqual([['Dairy', [['milk', null, null, null, 'pending', false]]]])
  })

  it('accepts a line of exactly 120 characters', () => {
    const line = `- ${'y'.repeat(118)}`
    expect(line).toHaveLength(120)
    expect(parseList(line).skipped).toEqual([])
  })

  it('handles Windows line endings and an empty paste', () => {
    expect(shape(parseList('## A\r\nmilk\r\n'))).toEqual([['A', [['milk', null, null, null, 'pending', false]]]])
    expect(parseList('')).toEqual({ title: null, sections: [], skipped: [] })
  })
})
