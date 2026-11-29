import type { Locale } from './locale'

/** Storage only ever uses base units (SPEC §2). Conversion happens in the formatters. */
export type BaseUnit = 'g' | 'ml' | 'pcs'

export const BASE_UNITS: readonly BaseUnit[] = ['g', 'ml', 'pcs']

export interface UnitInfo {
  readonly base: BaseUnit
  readonly factor: number
}

const G: UnitInfo = { base: 'g', factor: 1 }
const KG: UnitInfo = { base: 'g', factor: 1000 }
const ML: UnitInfo = { base: 'ml', factor: 1 }
const L: UnitInfo = { base: 'ml', factor: 1000 }
const PCS: UnitInfo = { base: 'pcs', factor: 1 }

/** SPEC §5 unit table. Tokens are lowercase; lookups ignore case and a trailing dot. */
const UNIT_TABLE: ReadonlyMap<string, UnitInfo> = new Map([
  ['g', G],
  ['gr', G],
  ['г', G],
  ['гр', G],
  ['kg', KG],
  ['кг', KG],
  ['ml', ML],
  ['мл', ML],
  ['l', L],
  ['л', L],
  ['pcs', PCS],
  ['pc', PCS],
  ['шт', PCS],
])

/** Regex alternation of every unit token, longest first so `kg` is tried before `g`. */
export const UNIT_PATTERN = `(?:${[...UNIT_TABLE.keys()].sort((a, b) => b.length - a.length).join('|')})`

/**
 * Pack words mean "pcs" and are kept in the note (SPEC §5). These are whole
 * words, not prefixes: a prefix like `can*` would read "2 candy bars" as two
 * cans of "bars". The Russian forms include the genitive plural (пачек, банок),
 * which the `пачк*` / `банк*` prefixes would miss.
 */
export const PACK_WORD_PATTERN = `(?:${[
  'cans?',
  'packs?',
  'packets?',
  'packages?',
  'bottles?',
  'пачк[аиу]',
  'пачек',
  'банк[аиу]',
  'банок',
  'бутылк[аиу]',
  'бутылок',
  'упаковк[аиу]',
  'упаковок',
  'упак',
].join('|')})`

/** A decimal with comma or dot, or a simple fraction. No sign, no thousands separators. */
export const NUMBER_PATTERN = String.raw`(?:\d+\/\d+|\d+(?:[.,]\d+)?)`

const NUMBER_RE = /^(?:(\d+)\/(\d+)|(\d+(?:[.,]\d+)?))$/u

export function lookupUnit(token: string): UnitInfo | null {
  return UNIT_TABLE.get(token.toLowerCase().replace(/\.$/u, '')) ?? null
}

export function parseNumber(text: string): number | null {
  const match = NUMBER_RE.exec(text.trim())
  if (!match) return null
  const [, numerator, denominator, decimal] = match
  if (numerator !== undefined && denominator !== undefined) {
    const d = Number(denominator)
    return d === 0 ? null : Number(numerator) / d
  }
  return decimal === undefined ? null : Number(decimal.replace(',', '.'))
}

/** Base quantities live on a 0.01 grid, so the formatters can print them exactly. */
export function roundBase(value: number): number {
  return Math.round(value * 100) / 100
}

/** At most 2 decimals, no thousands separators (the parser would read "1,500" as 1.5). */
export function formatNumber(value: number, locale: Locale): string {
  const fixed = roundBase(value).toFixed(2)
  const trimmed = fixed.replace(/0+$/u, '').replace(/\.$/u, '')
  return locale === 'ru' ? trimmed.replace('.', ',') : trimmed
}

export type DisplayUnit = 'g' | 'kg' | 'ml' | 'l' | 'pcs'

export const DISPLAY_UNITS: readonly DisplayUnit[] = ['g', 'kg', 'ml', 'l', 'pcs']

const DISPLAY_FACTORS: Record<DisplayUnit, UnitInfo> = { g: G, kg: KG, ml: ML, l: L, pcs: PCS }

/** The unit the formatter would show (kg / l only when exact to 2 decimals). */
export function toDisplayQuantity(quantity: number, unit: BaseUnit): { value: number; unit: DisplayUnit } {
  const hundredths = Math.round(quantity * 100)
  if (unit !== 'pcs' && hundredths >= 100_000 && hundredths % 1000 === 0) {
    return { value: hundredths / 100_000, unit: unit === 'g' ? 'kg' : 'l' }
  }
  return { value: roundBase(quantity), unit }
}

export function fromDisplayQuantity(value: number, unit: DisplayUnit): { quantity: number; unit: BaseUnit } {
  const info = DISPLAY_FACTORS[unit]
  return { quantity: roundBase(value * info.factor), unit: info.base }
}

const UNIT_LABELS: Record<Locale, Record<DisplayUnit, string>> = {
  en: { g: 'g', kg: 'kg', ml: 'ml', l: 'l', pcs: 'pcs' },
  ru: { g: 'г', kg: 'кг', ml: 'мл', l: 'л', pcs: 'шт' },
}

/**
 * Formats a base quantity for display and for the exported list.
 * kg / l are used only when the value is ≥ 1000 and converts exactly to 2 decimals,
 * so `parseItemLine` always reads back the same base value (SPEC §5).
 */
export function formatQuantity(quantity: number, unit: BaseUnit, locale: Locale): string {
  const labels = UNIT_LABELS[locale]
  const hundredths = Math.round(quantity * 100)
  if (unit !== 'pcs' && hundredths >= 100_000 && hundredths % 1000 === 0) {
    const big = unit === 'g' ? 'kg' : 'l'
    return `${formatNumber(hundredths / 100_000, locale)} ${labels[big]}`
  }
  return `${formatNumber(quantity, locale)} ${labels[unit]}`
}
