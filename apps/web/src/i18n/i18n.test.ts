import { describe, expect, it } from 'vitest'
import { detectLocale, interpolate, setLocale, t } from './index'

describe('detectLocale', () => {
  it('maps ru-* to ru and everything else to en', () => {
    expect(detectLocale('ru')).toBe('ru')
    expect(detectLocale('ru-RU')).toBe('ru')
    expect(detectLocale('RU-ru')).toBe('ru')
    expect(detectLocale('en-US')).toBe('en')
    expect(detectLocale('uk-UA')).toBe('en')
    expect(detectLocale('')).toBe('en')
  })
})

describe('interpolate', () => {
  it('replaces known placeholders and keeps unknown ones', () => {
    expect(interpolate('Taken ({n})', { n: 3 })).toBe('Taken (3)')
    expect(interpolate('{a} · {b}', { a: 'x' })).toBe('x · {b}')
    expect(interpolate('no params')).toBe('no params')
  })
})

describe('t', () => {
  it('follows the current locale', () => {
    setLocale('ru')
    expect(t('app.placeholder')).toBe('Здесь будет ваш список покупок.')
    setLocale('en')
    expect(t('app.placeholder')).toBe('Your shopping list will live here.')
  })
})
