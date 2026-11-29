import type { BaseUnit } from '../units'
import type { ParsedItemLine } from './parseItemLine'

export interface ParsedListItem extends ParsedItemLine {
  /** `[x]`, ✅ ☑ ✔: already bought. Skipped on import unless the user opts in. */
  checked: boolean
  /** The line after its list marker and checkbox; appended to a note when units can't merge. */
  raw: string
  /** 1-based line number in the pasted text, used as the preview row key. */
  lineNo: number
}

export interface ParsedSection {
  /** null for items that come before any heading. */
  name: string | null
  items: ParsedListItem[]
}

export type SkipReason = 'too_long' | 'no_name'

export interface SkippedLine {
  lineNo: number
  text: string
  reason: SkipReason
}

export interface ParsedList {
  title: string | null
  sections: ParsedSection[]
  skipped: SkippedLine[]
}

export type LineStatus = 'pending' | 'taken' | 'unavailable'

/** One exported line: what `serializeList` writes. */
export interface ListLine {
  name: string
  quantity: number | null
  unit: BaseUnit | null
  note: string | null
  status: LineStatus
}

export interface ListSection {
  name: string
  lines: ListLine[]
}
