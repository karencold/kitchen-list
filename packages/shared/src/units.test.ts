import { describe, expect, it } from 'vitest'
import {
  formatNumber,
  formatQuantity,
  fromDisplayQuantity,
  lookupUnit,
  parseNumber,
  roundBase,
  toDisplayQuantity,
} from './units'

describe('lookupUnit', () => {
  it.each([
    ['g', 'g', 1],
    ['gr', 'g', 1],
    ['г', 'g', 1],
    ['гр', 'g', 1],
    ['kg', 'g', 1000],
    ['кг', 'g', 1000],
    ['ml', 'ml', 1],
    ['мл', 'ml', 1],
    ['l', 'ml', 1000],
    ['л', 'ml', 1000],
    ['pcs', 'pcs', 1],
    ['pc', 'pcs', 1],
    ['шт', 'pcs', 1],
  ])('%s → %s ×%d', (token, base, factor) => {
    expect(lookupUnit(token)).toEqual({ base, factor })
  })

  it('ignores case and a trailing dot', () => {
    expect(lookupUnit('KG')).toEqual({ base: 'g', factor: 1000 })
    expect(lookupUnit('Кг')).toEqual({ base: 'g', factor: 1000 })
    expect(lookupUnit('шт.')).toEqual({ base: 'pcs', factor: 1 })
    expect(lookupUnit('гр.')).toEqual({ base: 'g', factor: 1 })
  })

  it('returns null for anything outside the table', () => {
    for (const token of ['kgs', 'mg', 'литр', 'штук', 'cans', 'constructor', '']) {
      expect(lookupUnit(token)).toBeNull()
    }
  })
})

describe('parseNumber', () => {
  it.each([
    ['10', 10],
    ['0,5', 0.5],
    ['1.25', 1.25],
    ['1/2', 0.5],
    ['3/4', 0.75],
    ['0', 0],
  ])('%s → %d', (text, value) => {
    expect(parseNumber(text)).toBe(value)
  })

  it('rejects malformed numbers and a zero denominator', () => {
    for (const text of ['1/0', 'abc', '1,2,3', '.5', '1.', '-1', '']) {
      expect(parseNumber(text)).toBeNull()
    }
  })
})

describe('roundBase', () => {
  it('rounds to 0.01 and removes float noise', () => {
    expect(roundBase(1.1 * 1000)).toBe(1100)
    expect(roundBase((1 / 3) * 1000)).toBe(333.33)
    expect(roundBase(0.1 + 0.2)).toBe(0.3)
  })
})

describe('formatNumber', () => {
  it('uses at most 2 decimals, no thousands separators, and the locale decimal mark', () => {
    expect(formatNumber(1500, 'en')).toBe('1500')
    expect(formatNumber(1.5, 'en')).toBe('1.5')
    expect(formatNumber(1.5, 'ru')).toBe('1,5')
    expect(formatNumber(0.25, 'ru')).toBe('0,25')
    expect(formatNumber(2, 'ru')).toBe('2')
    expect(formatNumber(1234567.8, 'en')).toBe('1234567.8')
  })
})

describe('toDisplayQuantity / fromDisplayQuantity (edit sheet)', () => {
  it('picks kg/l only when exact, like formatQuantity', () => {
    expect(toDisplayQuantity(1500, 'g')).toEqual({ value: 1.5, unit: 'kg' })
    expect(toDisplayQuantity(1234, 'g')).toEqual({ value: 1234, unit: 'g' })
    expect(toDisplayQuantity(2000, 'ml')).toEqual({ value: 2, unit: 'l' })
    expect(toDisplayQuantity(12, 'pcs')).toEqual({ value: 12, unit: 'pcs' })
  })

  it('converts back to base units, rounded', () => {
    expect(fromDisplayQuantity(1.5, 'kg')).toEqual({ quantity: 1500, unit: 'g' })
    expect(fromDisplayQuantity(0.333, 'l')).toEqual({ quantity: 333, unit: 'ml' })
    expect(fromDisplayQuantity(3, 'pcs')).toEqual({ quantity: 3, unit: 'pcs' })
  })
})

describe('formatQuantity', () => {
  it.each([
    [500, 'g', 'en', '500 g'],
    [1000, 'g', 'en', '1 kg'],
    [1500, 'g', 'ru', '1,5 кг'],
    [1010, 'g', 'en', '1.01 kg'],
    [12000, 'g', 'en', '12 kg'],
    [1234, 'g', 'en', '1234 g'],
    [1000.5, 'g', 'en', '1000.5 g'],
    [333.33, 'g', 'ru', '333,33 г'],
    [999, 'g', 'en', '999 g'],
    [1000, 'ml', 'en', '1 l'],
    [2500, 'ml', 'ru', '2,5 л'],
    [250, 'ml', 'ru', '250 мл'],
    [10, 'pcs', 'en', '10 pcs'],
    [10, 'pcs', 'ru', '10 шт'],
    [1000, 'pcs', 'en', '1000 pcs'],
    [0.5, 'pcs', 'en', '0.5 pcs'],
  ] as const)('%d %s (%s) → %s', (quantity, unit, locale, expected) => {
    expect(formatQuantity(quantity, unit, locale)).toBe(expected)
  })
})
