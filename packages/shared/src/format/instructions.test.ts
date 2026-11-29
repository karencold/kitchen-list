import { describe, expect, it } from 'vitest'
import { buildAiInstructions } from './instructions'
import { parseList } from './parseList'

describe('buildAiInstructions', () => {
  it('lists the current sections in the current order, in English', () => {
    const text = buildAiInstructions({
      sections: ['Bakery', 'Produce', 'Dairy & eggs', 'Other'],
      fallback: 'Other',
      locale: 'en',
    })
    expect(text).toContain('in this order: "Bakery", "Produce", "Dairy & eggs", "Other". If nothing fits, use "Other".')
    expect(text).toContain('in English')
    expect(text).toContain('Units: g, kg, ml, l, pcs.')
    expect(text).not.toMatch(/\{\w+\}/u)
  })

  it('uses the Russian template, quotes and units for ru', () => {
    const text = buildAiInstructions({
      sections: ['Овощи и фрукты', 'Другое'],
      fallback: 'Другое',
      locale: 'ru',
    })
    expect(text).toContain('в этом порядке: «Овощи и фрукты», «Другое». Если ничего не подходит, используй «Другое».')
    expect(text).toContain('Единицы: г, кг, мл, л, шт.')
    expect(text).not.toMatch(/\{\w+\}/u)
  })

  it('describes a format that the parser reads with nothing skipped', () => {
    // An answer written exactly to the template, as an assistant would.
    for (const answer of [
      `## Produce
- [ ] Tomatoes 500 g — ripe, for salad
- [ ] Basil
## Dairy & eggs
- [ ] Milk 1 l
- [ ] Eggs 10 pcs
## Pantry
- [ ] Flour 1 kg — for bread
- [ ] Olive oil 500 ml`,
      `## Овощи и фрукты
- [ ] Помидоры 500 г — спелые
- [ ] Укроп
## Молочное и яйца
- [ ] Молоко 1 л
- [ ] Яйца 10 шт
## Бакалея
- [ ] Мука 1 кг — для хлеба`,
    ]) {
      const list = parseList(answer)
      expect(list.skipped).toEqual([])
      expect(list.sections.flatMap((s) => s.items).every((i) => !i.checked)).toBe(true)
    }
  })
})
