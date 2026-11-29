import { describe, expect, it } from 'vitest'
import { en } from './en'
import { detectLocale, interpolate, setLocale, t } from './index'
import { ru } from './ru'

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
    expect(t('list.taken', { n: 2 })).toBe('Взято (2)')
    setLocale('en')
    expect(t('list.taken', { n: 2 })).toBe('Taken (2)')
  })
})

describe('dictionaries', () => {
  it('use the same placeholders in both languages', () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(placeholders(ru[key]), key).toEqual(placeholders(en[key]))
    }
  })

  it('has no empty strings', () => {
    for (const [key, value] of [...Object.entries(en), ...Object.entries(ru)]) expect(value.trim(), key).not.toBe('')
  })
})
