import { describe, expect, it } from 'vitest'
import { NOT_IN_STORE, isStatusKeyword, startsWithResultTitle } from './keywords'

describe('isStatusKeyword', () => {
  it('recognizes en and ru keywords regardless of case and punctuation', () => {
    for (const text of [
      'not in store',
      'Not in store!',
      'NOT AVAILABLE',
      'out of stock',
      'нет в магазине',
      'Нет в наличии.',
      'не было',
    ]) {
      expect(isStatusKeyword(text)).toBe(true)
    }
  })

  it('needs the whole text to be a keyword', () => {
    for (const text of ['ripe', 'not in store yet', 'нет', 'было', 'ripe — not in store', '']) {
      expect(isStatusKeyword(text)).toBe(false)
    }
  })

  it('recognizes the canonical keyword the serializer writes, in both locales', () => {
    expect(isStatusKeyword(NOT_IN_STORE.en)).toBe(true)
    expect(isStatusKeyword(NOT_IN_STORE.ru)).toBe(true)
  })
})

describe('startsWithResultTitle', () => {
  it('matches result titles in both languages', () => {
    expect(startsWithResultTitle('Shopping result · 2026-11-29')).toBe(true)
    expect(startsWithResultTitle('Итог покупок · 2026-11-29')).toBe(true)
    expect(startsWithResultTitle('shopping RESULT')).toBe(true)
  })

  it('does not match other headings', () => {
    expect(startsWithResultTitle('Shopping list')).toBe(false)
    expect(startsWithResultTitle('Dairy & eggs')).toBe(false)
  })
})
