import { startsWithResultTitle } from '../keywords'
import { parseItemLine } from './parseItemLine'
import type { ParsedList, ParsedSection, SkippedLine } from './types'

/** Longer lines are listed as skipped (SPEC §5). */
export const MAX_LINE_LENGTH = 120

const FENCE = /^(?:```|~~~)/u
const HORIZONTAL_RULE = /^([-*_])(?:\s*\1){2,}$/u
const HEADING = /^(#{1,6})(?:\s+(.*))?$/u
const BOLD_LINE = /^(?:\*\*(.+)\*\*|__(.+)__):?$/u
const LIST_MARKER = /^(?:[-*+•]|\d{1,3}[.)])(?:\s+|(?=\[))/u
const CHECKBOX = /^\[([ xX]?)\]\s*/u
const EMOJI_MARKER = /^(✅|☑️?|✔️?|⬜️?|☐)\s*/u
const CHECKED_EMOJI = /^(?:✅|☑|✔)/u

type Line =
  | { kind: 'ignore' }
  | { kind: 'too_long'; text: string }
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'section'; text: string }
  | { kind: 'item'; rest: string; checked: boolean }

/**
 * Parses an assistant's markdown checklist (SPEC §5). Tolerant, but it never
 * guesses: anything it can't read is returned in `skipped`, never dropped.
 */
export function parseList(text: string): ParsedList {
  const lines = text.split(/\r?\n/u).map(classify)
  const sections: ParsedSection[] = []
  const skipped: SkippedLine[] = []
  let title: string | null = null
  let current: ParsedSection | null = null

  lines.forEach((line, index) => {
    const lineNo = index + 1
    switch (line.kind) {
      case 'ignore':
        return
      case 'too_long':
        skipped.push({ lineNo, text: line.text, reason: 'too_long' })
        return
      case 'heading': {
        if (!line.text) return
        if (startsWithResultTitle(line.text) || (line.level === 1 && nextIsHeading(lines, index))) {
          title ??= line.text
          return
        }
        current = { name: line.text, items: [] }
        sections.push(current)
        return
      }
      case 'section':
        if (!line.text) return
        current = { name: line.text, items: [] }
        sections.push(current)
        return
      case 'item': {
        const parsed = parseItemLine(line.rest)
        if (!parsed) {
          skipped.push({ lineNo, text: line.rest, reason: 'no_name' })
          return
        }
        if (!current) {
          current = { name: null, items: [] }
          sections.push(current)
        }
        current.items.push({ ...parsed, checked: line.checked, raw: line.rest, lineNo })
        return
      }
    }
  })

  return { title, sections, skipped }
}

function classify(source: string): Line {
  const trimmed = source.trim()
  if (!trimmed || FENCE.test(trimmed) || HORIZONTAL_RULE.test(trimmed)) return { kind: 'ignore' }
  if (trimmed.length > MAX_LINE_LENGTH) return { kind: 'too_long', text: trimmed }

  const heading = HEADING.exec(trimmed)
  if (heading?.[1] !== undefined) {
    return { kind: 'heading', level: heading[1].length, text: cleanSectionName(heading[2] ?? '') }
  }

  const marker = stripMarker(trimmed)
  if (marker.marked) return { kind: 'item', rest: marker.rest, checked: marker.checked }

  // Section rules apply only to lines without a marker (SPEC §5).
  const bold = BOLD_LINE.exec(trimmed)
  if (bold) return { kind: 'section', text: cleanSectionName(bold[1] ?? bold[2] ?? '') }
  if (trimmed.endsWith(':')) {
    const name = trimmed.slice(0, -1)
    const parsed = parseItemLine(name)
    if (parsed && parsed.quantity === null) return { kind: 'section', text: cleanSectionName(name) }
  }
  return { kind: 'item', rest: trimmed, checked: false }
}

function stripMarker(text: string): { rest: string; marked: boolean; checked: boolean } {
  let rest = text
  let marked = false
  let checked = false

  const list = LIST_MARKER.exec(rest)
  if (list) {
    rest = rest.slice(list[0].length)
    marked = true
  }
  const box = CHECKBOX.exec(rest)
  if (box) {
    checked = box[1] === 'x' || box[1] === 'X'
    rest = rest.slice(box[0].length)
    marked = true
  } else {
    const emoji = EMOJI_MARKER.exec(rest)
    if (emoji?.[1] !== undefined) {
      checked = CHECKED_EMOJI.test(emoji[1])
      rest = rest.slice(emoji[0].length)
      marked = true
    }
  }
  return { rest: rest.trim(), marked, checked }
}

/** `**Dairy:**` → `Dairy`. */
function cleanSectionName(text: string): string {
  let name = text.replace(/\s+/gu, ' ').trim()
  const bold = /^(?:\*\*(.+)\*\*|__(.+)__)$/u.exec(name)
  if (bold) name = (bold[1] ?? bold[2] ?? '').trim()
  return name.replace(/\s*:$/u, '').trim()
}

function nextIsHeading(lines: readonly Line[], index: number): boolean {
  for (let i = index + 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line || line.kind === 'ignore') continue
    return line.kind === 'heading' || line.kind === 'section'
  }
  return false
}
