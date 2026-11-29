import { describe, expect, it } from 'vitest'
import { mulberry32, pick } from '../../test/prng'
import type { Locale } from '../locale'
import { parseList } from './parseList'
import { resultTitle, serializeList } from './serializeList'
import type { ListSection, ParsedList } from './types'

/** What a parsed list means as app state: checked lines are taken. */
function asSections(list: ParsedList): ListSection[] {
  return list.sections
    .filter((section) => section.items.length > 0)
    .map((section) => ({
      name: section.name ?? 'Other',
      lines: section.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        note: item.note,
        status: item.checked ? 'taken' : item.status,
      })),
    }))
}

const SAMPLE: ListSection[] = [
  {
    name: 'Dairy & eggs',
    lines: [
      { name: 'Milk', quantity: 1000, unit: 'ml', note: null, status: 'taken' },
      { name: 'Eggs', quantity: 10, unit: 'pcs', note: null, status: 'taken' },
    ],
  },
  {
    name: 'Produce',
    lines: [
      { name: 'Tomatoes', quantity: 500, unit: 'g', note: null, status: 'unavailable' },
      { name: 'Tarragon', quantity: null, unit: null, note: null, status: 'pending' },
    ],
  },
  { name: 'Empty', lines: [] },
]

describe('serializeList', () => {
  it('writes the SPEC §5 result example exactly', () => {
    expect(serializeList(SAMPLE, { locale: 'en', title: resultTitle('en', '2026-11-29') })).toBe(
      `# Shopping result · 2026-11-29
## Dairy & eggs
- [x] Milk 1 l
- [x] Eggs 10 pcs
## Produce
- [ ] Tomatoes 500 g — not in store
- [ ] Tarragon`,
    )
  })

  it('writes units, decimals and the keyword in Russian', () => {
    const sections: ListSection[] = [
      {
        name: 'Молочное',
        lines: [
          { name: 'Сливки', quantity: 500, unit: 'ml', note: 'жирные', status: 'unavailable' },
          { name: 'Мука', quantity: 1500, unit: 'g', note: null, status: 'pending' },
        ],
      },
    ]
    expect(serializeList(sections, { locale: 'ru', title: resultTitle('ru', '2026-11-29') })).toBe(
      `# Итог покупок · 2026-11-29
## Молочное
- [ ] Сливки 500 мл — жирные — нет в магазине
- [ ] Мука 1,5 кг`,
    )
  })

  it('keeps every value on one line', () => {
    const sections: ListSection[] = [
      { name: 'A\nB', lines: [{ name: 'x\ty', quantity: null, unit: null, note: 'one\ntwo', status: 'pending' }] },
    ]
    expect(serializeList(sections, { locale: 'en' })).toBe('## A B\n- [ ] x y — one two')
  })
})

describe('round-trip: parseList(serializeList(x)) gives x back (SPEC §5)', () => {
  it.each(['en', 'ru'] as const)('holds for the sample in %s', (locale) => {
    const text = serializeList(SAMPLE, { locale, title: resultTitle(locale, '2026-11-29') })
    const parsed = parseList(text)
    expect(parsed.skipped).toEqual([])
    expect(asSections(parsed)).toEqual(SAMPLE.filter((s) => s.lines.length > 0))
  })

  it('re-importing a result, checked items skipped, gives exactly the not-bought and unavailable items', () => {
    const parsed = parseList(serializeList(SAMPLE, { locale: 'en', title: resultTitle('en', '2026-11-29') }))
    const open = parsed.sections.flatMap((s) => s.items.filter((i) => !i.checked).map((i) => [i.name, i.status]))
    expect(open).toEqual([
      ['Tomatoes', 'unavailable'],
      ['Tarragon', 'pending'],
    ])
  })

  it('keeps notes with dashes and a keyword-like segment that is not last', () => {
    const sections: ListSection[] = [
      {
        name: 'Produce',
        lines: [
          { name: 'Tomatoes', quantity: 500, unit: 'g', note: 'not in store — ripe', status: 'pending' },
          { name: 'Soup', quantity: null, unit: null, note: 'chicken - spicy', status: 'unavailable' },
        ],
      },
    ]
    for (const locale of ['en', 'ru'] as const) {
      expect(asSections(parseList(serializeList(sections, { locale })))).toEqual(sections)
    }
  })

  it('holds for 1500 seeded random messy documents in both locales', () => {
    const random = mulberry32(42)
    for (let i = 0; i < 1500; i++) {
      const doc = messyDocument(random)
      const first = asSections(parseList(doc))
      const locale: Locale = pick(random, ['en', 'ru'] as const)
      const text = serializeList(first, { locale })
      const second = parseList(text)
      expect(second.skipped, text).toEqual([])
      expect(asSections(second), `${doc}\n----\n${text}`).toEqual(first)
    }
  })
})

const NAMES = [
  'Milk',
  'молоко',
  'Eggs',
  'Яйца',
  'Tomatoes',
  'Помидоры',
  '7up',
  'Coca-Cola',
  'Молоко 3,2%',
  'сыр',
  'Dr. Pepper',
  'Хлеб',
  'Vitamin B12',
  'Сметана 20%',
  'Ёлочные игрушки',
  'Dairy',
]
const SUFFIX_QUANTITIES = ['', '', ' 1 l', ' 2л', ' 0,5 л', ' 500 g', ' 1/2 kg', ' 10', ' 10 шт.', ' 200 гр', ' 1.5 кг', ' 3 cans', ' 2 пачки', ' 2-3 шт', ' 2 - 3 pcs']
const PREFIX_QUANTITIES = ['', '', '', '0,5 л ', '2 ', '500г ', '1/2 kg ']
const PARENS = ['', '', '', ' (тильзитер)', ' (2%)', ' (out of stock)']
const NOTES = ['', '', '', ' — ripe', ' - спелые', ' – for salad', ' — not in store', ' — нет в магазине', ' — ripe — not in store', ' — a - b']
const MARKERS = ['', '- ', '* ', '• ', '1. ', '2) ', '- [ ] ', '- [x] ', '[X] ', '✅ ', '☐ ', '⬜ ']
const HEADINGS = ['## Dairy', '### Овощи', '**Bakery**', '**Молочное:**', 'Frozen:', '# Pantry', '## 🥛 Drinks']
const NOISE = ['', '---', '```markdown', '```']

function messyDocument(random: () => number): string {
  const lines: string[] = []
  const count = 1 + Math.floor(random() * 12)
  for (let i = 0; i < count; i++) {
    const roll = random()
    if (roll < 0.15) lines.push(pick(random, HEADINGS))
    else if (roll < 0.22) lines.push(pick(random, NOISE))
    else {
      lines.push(
        pick(random, MARKERS) +
          pick(random, PREFIX_QUANTITIES) +
          pick(random, NAMES) +
          pick(random, PARENS) +
          pick(random, SUFFIX_QUANTITIES) +
          pick(random, NOTES),
      )
    }
  }
  return lines.join('\n')
}
