import { describe, expect, it } from 'vitest'
import { normalizeName } from './normalize'

describe('normalizeName', () => {
  it.each([
    ['Milk', 'milk'],
    ['  Dairy   &  Eggs ', 'dairy eggs'],
    ['Coca-Cola', 'coca cola'],
    ['Dr. Pepper', 'dr pepper'],
    ['«Сыр»', 'сыр'],
    ['Ёжик ЁЛКА', 'ежик елка'],
    ['Молоко 3,2%', 'молоко 3 2%'],
    ['100%', '100%'],
    ['milk  2', 'milk 2'],
    ['🥛 milk', '🥛 milk'],
    ['...', ''],
    ['', ''],
  ])('%j → %j', (input, expected) => {
    expect(normalizeName(input)).toBe(expected)
  })

  it('composes decomposed characters first, so ё written as е + U+0308 still maps to е', () => {
    expect(normalizeName('Ёжик')).toBe('ежик')
    expect(normalizeName('йогурт')).toBe('йогурт')
  })

  it('is idempotent', () => {
    for (const input of ['  Dairy & Eggs ', 'Ёлка-палка!', 'Молоко 3,2%']) {
      expect(normalizeName(normalizeName(input))).toBe(normalizeName(input))
    }
  })
})
