import { describe, expect, it } from 'vitest'
import { mulberry32, pick } from '../../test/prng'
import { formatQuantity, type BaseUnit } from '../units'
import type { Locale } from '../locale'
import { parseItemLine, type ParsedItemLine } from './parseItemLine'

type Expected = Partial<ParsedItemLine> & Pick<ParsedItemLine, 'name'>

function item(expected: Expected): ParsedItemLine {
  return { quantity: null, unit: null, note: null, status: 'pending', ...expected }
}

function check(cases: ReadonlyArray<readonly [string, Expected]>) {
  it.each(cases)('%j', (input, expected) => {
    expect(parseItemLine(input)).toEqual(item(expected))
  })
}

describe('parseItemLine: SPEC §10 messy inputs (markers already stripped by parseList)', () => {
  check([
    ['молоко 2л', { name: 'молоко', quantity: 2000, unit: 'ml' }],
    ['eggs 10', { name: 'eggs', quantity: 10, unit: 'pcs' }],
    ['сыр (тильзитер) 300г', { name: 'сыр', quantity: 300, unit: 'g', note: 'тильзитер' }],
    ['хлеб', { name: 'хлеб' }],
    ['0,5 л сливки', { name: 'сливки', quantity: 500, unit: 'ml' }],
  ])
})

describe('parseItemLine: SPEC §5 examples', () => {
  check([
    ['Milk 1 l', { name: 'Milk', quantity: 1000, unit: 'ml' }],
    ['Eggs 10 pcs', { name: 'Eggs', quantity: 10, unit: 'pcs' }],
    ['Tomatoes 500 g — ripe, for salad', { name: 'Tomatoes', quantity: 500, unit: 'g', note: 'ripe, for salad' }],
    ['Tomatoes 500 g — not in store', { name: 'Tomatoes', quantity: 500, unit: 'g', status: 'unavailable' }],
    ['Tarragon', { name: 'Tarragon' }],
  ])
})

describe('parseItemLine: quantity and unit', () => {
  check([
    // Every unit from the table, at the end and at the start.
    ['Flour 1 kg', { name: 'Flour', quantity: 1000, unit: 'g' }],
    ['Мука 1,5 кг', { name: 'Мука', quantity: 1500, unit: 'g' }],
    ['Мука 1.5 кг', { name: 'Мука', quantity: 1500, unit: 'g' }],
    ['Cheese 200 gr', { name: 'Cheese', quantity: 200, unit: 'g' }],
    ['Творог 200 гр', { name: 'Творог', quantity: 200, unit: 'g' }],
    ['Cream 200 ml', { name: 'Cream', quantity: 200, unit: 'ml' }],
    ['Сливки 200 мл', { name: 'Сливки', quantity: 200, unit: 'ml' }],
    ['Сок 1 л', { name: 'Сок', quantity: 1000, unit: 'ml' }],
    ['Lemon 1 pc', { name: 'Lemon', quantity: 1, unit: 'pcs' }],
    ['Яйца 10 шт', { name: 'Яйца', quantity: 10, unit: 'pcs' }],
    ['500г творог', { name: 'творог', quantity: 500, unit: 'g' }],
    ['2 kg potatoes', { name: 'potatoes', quantity: 2000, unit: 'g' }],
    // Case, a trailing dot, no space between number and unit.
    ['Milk 1 L', { name: 'Milk', quantity: 1000, unit: 'ml' }],
    ['Milk 1l.', { name: 'Milk', quantity: 1000, unit: 'ml' }],
    ['Яйца 10 шт.', { name: 'Яйца', quantity: 10, unit: 'pcs' }],
    ['Творог 200 гр.', { name: 'Творог', quantity: 200, unit: 'g' }],
    ['Сыр 300 Г', { name: 'Сыр', quantity: 300, unit: 'g' }],
    // Fractions and rounding.
    ['Flour 1/2 kg', { name: 'Flour', quantity: 500, unit: 'g' }],
    ['Flour 1/3 kg', { name: 'Flour', quantity: 333.33, unit: 'g' }],
    ['Water 1.1 l', { name: 'Water', quantity: 1100, unit: 'ml' }],
    ['Cabbage 0.5', { name: 'Cabbage', quantity: 0.5, unit: 'pcs' }],
    // Bare number = pcs, but only as its own token.
    ['2 large eggs', { name: 'large eggs', quantity: 2, unit: 'pcs' }],
    ['7up', { name: '7up' }],
    ['7up 2 l', { name: '7up', quantity: 2000, unit: 'ml' }],
    ['Vitamin B12 2 pcs', { name: 'Vitamin B12', quantity: 2, unit: 'pcs' }],
    // `%` is never a quantity.
    ['Молоко 3,2%', { name: 'Молоко 3,2%' }],
    ['Молоко 3,2% 1 л', { name: 'Молоко 3,2%', quantity: 1000, unit: 'ml' }],
    ['Сметана 20% 300 г', { name: 'Сметана 20%', quantity: 300, unit: 'g' }],
    ['3,2% молоко', { name: '3,2% молоко' }],
    // Units outside the table are not guessed.
    ['Vitamin C 1000 mg', { name: 'Vitamin C 1000 mg' }],
    ['Яйца 10 штук', { name: 'Яйца 10 штук' }],
    ['2kgs flour', { name: '2kgs flour' }],
    // Zero is not a quantity.
    ['Milk 0 l', { name: 'Milk 0 l' }],
    // Dates and hyphenated names are not ranges or separators.
    ['Party 2026-11-29', { name: 'Party 2026-11-29' }],
    ['Coca-Cola 2 l', { name: 'Coca-Cola', quantity: 2000, unit: 'ml' }],
  ])
})

describe('parseItemLine: pack words → pcs, word kept in the note', () => {
  check([
    ['Фасоль 2 банки', { name: 'Фасоль', quantity: 2, unit: 'pcs', note: 'банки' }],
    ['Фасоль 5 банок', { name: 'Фасоль', quantity: 5, unit: 'pcs', note: 'банок' }],
    ['Масло 1 пачка', { name: 'Масло', quantity: 1, unit: 'pcs', note: 'пачка' }],
    ['Масло 2 пачки', { name: 'Масло', quantity: 2, unit: 'pcs', note: 'пачки' }],
    ['Масло 5 пачек', { name: 'Масло', quantity: 5, unit: 'pcs', note: 'пачек' }],
    ['Сок 1 бутылка', { name: 'Сок', quantity: 1, unit: 'pcs', note: 'бутылка' }],
    ['Сок 6 бутылок', { name: 'Сок', quantity: 6, unit: 'pcs', note: 'бутылок' }],
    ['Чай 2 упаковки', { name: 'Чай', quantity: 2, unit: 'pcs', note: 'упаковки' }],
    ['Чай 2 упак.', { name: 'Чай', quantity: 2, unit: 'pcs', note: 'упак' }],
    ['Beans 2 cans', { name: 'Beans', quantity: 2, unit: 'pcs', note: 'cans' }],
    ['Beans 1 can', { name: 'Beans', quantity: 1, unit: 'pcs', note: 'can' }],
    ['Water 6 bottles', { name: 'Water', quantity: 6, unit: 'pcs', note: 'bottles' }],
    ['Yeast 3 packets', { name: 'Yeast', quantity: 3, unit: 'pcs', note: 'packets' }],
    ['Pasta 2 packs', { name: 'Pasta', quantity: 2, unit: 'pcs', note: 'packs' }],
    ['2 cans tomatoes', { name: 'tomatoes', quantity: 2, unit: 'pcs', note: 'cans' }],
    ['Beans 2 cans — black', { name: 'Beans', quantity: 2, unit: 'pcs', note: 'cans, black' }],
    // Whole words only: `can*` as a prefix would turn these into packs.
    ['2 candy bars', { name: 'candy bars', quantity: 2, unit: 'pcs' }],
    ['2 canned tomatoes', { name: 'canned tomatoes', quantity: 2, unit: 'pcs' }],
    ['Банки для засолки', { name: 'Банки для засолки' }],
  ])
})

describe('parseItemLine: ranges are kept raw in the note', () => {
  check([
    ['Яйца 2-3 шт', { name: 'Яйца', note: '2-3 шт' }],
    ['Eggs 2-3', { name: 'Eggs', note: '2-3' }],
    ['Eggs 2–3 pcs', { name: 'Eggs', note: '2–3 pcs' }],
    ['Eggs 2 - 3 pcs', { name: 'Eggs', note: '2 - 3 pcs' }],
    ['2-3 яблока', { name: 'яблока', note: '2-3' }],
    ['Eggs 10 - 12 — large', { name: 'Eggs', note: '10 - 12, large' }],
    // A range at the end doesn't stop a quantity at the start (keeps re-parsing stable).
    ['1/2 kg молоко 2 - 3 pcs', { name: 'молоко', quantity: 500, unit: 'g', note: '2 - 3 pcs' }],
    ['500г Хлеб 2-3 шт', { name: 'Хлеб', quantity: 500, unit: 'g', note: '2-3 шт' }],
    // A range at the start does.
    ['2-3 1 l milk', { name: '1 l milk', note: '2-3' }],
    // Only a hyphen or en dash between standalone numbers is a range; the em dash
    // the serializer writes always separates, even after a name ending in a digit.
    ['Vitamin B12 — 2 - 3 pcs, for salad', { name: 'Vitamin B12', note: '2 - 3 pcs, for salad' }],
    ['Vitamin B12 - 2 pcs', { name: 'Vitamin B12', note: '2 pcs' }],
    ['Eggs 10 — 12 large', { name: 'Eggs', quantity: 10, unit: 'pcs', note: '12 large' }],
  ])
})

describe('parseItemLine: notes', () => {
  check([
    ['Кефир 1 л – обезжиренный', { name: 'Кефир', quantity: 1000, unit: 'ml', note: 'обезжиренный' }],
    ['Лук 1 кг - репчатый', { name: 'Лук', quantity: 1000, unit: 'g', note: 'репчатый' }],
    ['Bread (whole grain)', { name: 'Bread', note: 'whole grain' }],
    ['Milk 1 l (2 bottles)', { name: 'Milk', quantity: 1000, unit: 'ml', note: '2 bottles' }],
    ['Cheese (Gouda) 300 g — sliced', { name: 'Cheese', quantity: 300, unit: 'g', note: 'Gouda, sliced' }],
    ['Cheese (Gouda) (aged) 300 g', { name: 'Cheese', quantity: 300, unit: 'g', note: 'Gouda, aged' }],
    // Only the first separator splits; later dashes stay in the note.
    ['Soup — chicken - spicy', { name: 'Soup', note: 'chicken - spicy' }],
    ['Milk — ', { name: 'Milk' }],
    ['Bread ()', { name: 'Bread' }],
  ])
})

describe('parseItemLine: status keywords', () => {
  check([
    ['Tomatoes 500 g — ripe — not in store', { name: 'Tomatoes', quantity: 500, unit: 'g', note: 'ripe', status: 'unavailable' }],
    ['Tomatoes 500 g (not in store)', { name: 'Tomatoes', quantity: 500, unit: 'g', status: 'unavailable' }],
    ['Tomatoes — ripe (not in store)', { name: 'Tomatoes', note: 'ripe', status: 'unavailable' }],
    ['Tomatoes — Not in store!', { name: 'Tomatoes', status: 'unavailable' }],
    ['Помидоры 500 г — нет в магазине', { name: 'Помидоры', quantity: 500, unit: 'g', status: 'unavailable' }],
    ['Помидоры — спелые — нет в наличии', { name: 'Помидоры', note: 'спелые', status: 'unavailable' }],
    ['Эстрагон (не было)', { name: 'Эстрагон', status: 'unavailable' }],
    ['Tarragon — out of stock', { name: 'Tarragon', status: 'unavailable' }],
    // Only the last segment counts, and it has to be the whole keyword.
    ['Tomatoes — not in store — ripe', { name: 'Tomatoes', note: 'not in store — ripe' }],
    ['Tomatoes — not in store yet', { name: 'Tomatoes', note: 'not in store yet' }],
  ])
})

describe('parseItemLine: cleanup and invalid lines', () => {
  check([
    ['  Milk    1   l  ', { name: 'Milk', quantity: 1000, unit: 'ml' }],
    ['Milk 1 l', { name: 'Milk', quantity: 1000, unit: 'ml' }],
    ['Dairy:', { name: 'Dairy' }],
    ['Milk, 1 l', { name: 'Milk', quantity: 1000, unit: 'ml' }],
    // Trailing punctuation doesn't hide the quantity.
    ['Milk 1 l:', { name: 'Milk', quantity: 1000, unit: 'ml' }],
    ['Eggs 10;', { name: 'Eggs', quantity: 10, unit: 'pcs' }],
    ['Хлеб 1 шт,', { name: 'Хлеб', quantity: 1, unit: 'pcs' }],
    // A leading dash is a common bullet in Russian lists («— молоко»).
    ['— молоко 1 л', { name: 'молоко', quantity: 1000, unit: 'ml' }],
  ])

  it.each(['', '   ', '500 g', '10', '—', '(note only)', ':', '2-3 шт'])(
    '%j has no name → null',
    (input) => {
      expect(parseItemLine(input)).toBeNull()
    },
  )
})

describe('parseItemLine: formatQuantity output always parses back exactly', () => {
  it('holds for 3000 seeded random quantities in both locales', () => {
    const random = mulberry32(20261129)
    const units: readonly BaseUnit[] = ['g', 'ml', 'pcs']
    const locales: readonly Locale[] = ['en', 'ru']
    for (let i = 0; i < 3000; i++) {
      const unit = pick(random, units)
      const locale = pick(random, locales)
      const quantity =
        random() < 0.6
          ? 1 + Math.floor(random() * 5000)
          : Math.max(0.01, Math.round(random() * 2_000_000) / 100)
      const line = `Item ${formatQuantity(quantity, unit, locale)}`
      expect(parseItemLine(line), line).toEqual(item({ name: 'Item', quantity, unit }))
    }
  })
})
