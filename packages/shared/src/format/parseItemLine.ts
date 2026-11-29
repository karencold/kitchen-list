import { isStatusKeyword } from '../keywords'
import {
  NUMBER_PATTERN,
  PACK_WORD_PATTERN,
  UNIT_PATTERN,
  lookupUnit,
  parseNumber,
  roundBase,
  type BaseUnit,
} from '../units'

export type ParsedStatus = 'pending' | 'unavailable'

export interface ParsedItemLine {
  /** Display name as written (whitespace collapsed). */
  name: string
  /** In base units (g, ml, pcs), on a 0.01 grid. */
  quantity: number | null
  unit: BaseUnit | null
  note: string | null
  status: ParsedStatus
}

interface Measure {
  quantity: number
  unit: BaseUnit
  packWord: string | null
}

const NUM = NUMBER_PATTERN
const DASH = '[-–—]'
// JS `\b` is ASCII-only, so token boundaries are spelled out: a number is
// preceded by start or whitespace, and a unit is followed by end or whitespace.
const END_RANGE = new RegExp(
  String.raw`(?<=^|\s)(${NUM}\s*${DASH}\s*${NUM}(?:\s*(?:${UNIT_PATTERN}|${PACK_WORD_PATTERN}))?)\.?$`,
  'iu',
)
const END_QUANTITY = new RegExp(
  String.raw`(?<=^|\s)(${NUM})(?:\s*(?:(${UNIT_PATTERN})|(${PACK_WORD_PATTERN})))?\.?$`,
  'iu',
)
const START_RANGE = new RegExp(
  String.raw`^(${NUM}\s*${DASH}\s*${NUM}(?:\s*(?:${UNIT_PATTERN}|${PACK_WORD_PATTERN})(?=\.?\s))?)\.?\s+(.+)$`,
  'iu',
)
const START_QUANTITY = new RegExp(
  String.raw`^(${NUM})(?:\s*(?:(${UNIT_PATTERN})|(${PACK_WORD_PATTERN}))\.?)?\s+(.+)$`,
  'iu',
)
/** ` — `, ` – ` or ` - ` with whitespace on both sides. */
const SEPARATOR = /\s[-–—]\s/gu
const TRAILING_PARENS = /\(([^()]*)\)$/u
const EDGE_PUNCTUATION = /^[\s:;,—–-]+|[\s:;,—–-]+$/gu
/** "Milk 1 l:" — stripped first so it doesn't hide the quantity. */
const TRAILING_PUNCTUATION = /[\s:;,]+$/u

/**
 * Parses one item line (list markers and checkboxes already removed) into a
 * name, a base-unit quantity, a note and a status (SPEC §5). Returns null when
 * nothing is left for a name, e.g. "500 g" or "—".
 */
export function parseItemLine(input: string): ParsedItemLine | null {
  const text = input
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .replace(TRAILING_PUNCTUATION, '')
    .trim()
  if (!text) return null

  const split = splitNote(text)
  let head = split.head
  let unavailable = false

  const parenNotes: string[] = []
  let measure: Measure | null = null
  let range: string | null = null

  // From the end: strip trailing "(…)" and take a quantity, until nothing changes.
  for (;;) {
    const before = head
    const parens = TRAILING_PARENS.exec(head)
    if (parens) {
      parenNotes.unshift((parens[1] ?? '').trim())
      head = head.slice(0, parens.index).trim()
    }
    if (!measure && range === null) {
      const rangeMatch = END_RANGE.exec(head)
      if (rangeMatch?.[1] !== undefined) {
        range = rangeMatch[1]
        head = head.slice(0, rangeMatch.index).trim()
      } else {
        const match = END_QUANTITY.exec(head)
        const parsed = match ? toMeasure(match[1], match[2], match[3]) : null
        if (match && parsed) {
          measure = parsed
          head = head.slice(0, match.index).trim()
        }
      }
    }
    if (head === before) break
  }

  // No quantity yet: try the start ("0,5 л сливки", "2-3 яблока"). A range found
  // at the end doesn't block this, or the name would keep a leading quantity that
  // the next parse would take ("1/2 kg молоко 2 - 3 pcs").
  if (!measure) {
    const rangeMatch = range === null ? START_RANGE.exec(head) : null
    if (rangeMatch?.[1] !== undefined && rangeMatch[2] !== undefined) {
      range = rangeMatch[1]
      head = rangeMatch[2]
    } else {
      const match = START_QUANTITY.exec(head)
      const parsed = match ? toMeasure(match[1], match[2], match[3]) : null
      if (match?.[4] !== undefined && parsed) {
        measure = parsed
        head = match[4]
      }
    }
  }

  const keptParenNotes = parenNotes.filter((note) => {
    if (!isStatusKeyword(note)) return true
    unavailable = true
    return false
  })

  const dash = takeStatusKeyword(split.note)
  if (dash.unavailable) unavailable = true

  const name = head.replace(EDGE_PUNCTUATION, '').trim()
  if (!name) return null

  const noteParts = [measure?.packWord ?? null, range, ...keptParenNotes, dash.note]
  const note = noteParts.filter((part): part is string => !!part).join(', ')

  return {
    name,
    quantity: measure?.quantity ?? null,
    unit: measure?.unit ?? null,
    note: note || null,
    status: unavailable ? 'unavailable' : 'pending',
  }
}

const ENDS_WITH_NUMBER = new RegExp(String.raw`(?:^|\s)${NUM}$`, 'u')
const STARTS_WITH_NUMBER = new RegExp(String.raw`^${NUM}(?![\p{L}\p{N}])`, 'u')

/**
 * Splits at the first dash separator. A hyphen or en dash between two
 * standalone numbers ("2 - 3 pcs") is part of a range, not the start of a note.
 * The em dash, which the serializer writes, always separates.
 */
function splitNote(text: string): { head: string; note: string | null } {
  for (const match of text.matchAll(SEPARATOR)) {
    const left = text.slice(0, match.index)
    const right = text.slice(match.index + match[0].length)
    const isRange = !match[0].includes('—') && ENDS_WITH_NUMBER.test(left) && STARTS_WITH_NUMBER.test(right)
    if (isRange) continue
    return { head: left.trim(), note: right.trim() || null }
  }
  return { head: text, note: null }
}

/** Drops a trailing "(keyword)" or a last dash segment that is a status keyword. */
function takeStatusKeyword(note: string | null): { note: string | null; unavailable: boolean } {
  if (!note) return { note: null, unavailable: false }

  const parens = TRAILING_PARENS.exec(note)
  if (parens && isStatusKeyword(parens[1] ?? '')) {
    return { note: note.slice(0, parens.index).trim() || null, unavailable: true }
  }

  let lastStart = 0
  let lastEnd = 0
  for (const match of note.matchAll(SEPARATOR)) {
    lastStart = match.index
    lastEnd = match.index + match[0].length
  }
  if (isStatusKeyword(note.slice(lastEnd))) {
    return { note: note.slice(0, lastStart).trim() || null, unavailable: true }
  }
  return { note, unavailable: false }
}

function toMeasure(
  numberText: string | undefined,
  unitText: string | undefined,
  packText: string | undefined,
): Measure | null {
  if (numberText === undefined) return null
  const value = parseNumber(numberText)
  if (value === null) return null

  const info = unitText === undefined ? null : lookupUnit(unitText)
  const quantity = roundBase(value * (info?.factor ?? 1))
  if (!(quantity > 0)) return null

  return { quantity, unit: info?.base ?? 'pcs', packWord: packText ?? null }
}
