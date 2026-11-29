import { NOT_IN_STORE, RESULT_TITLE } from '../keywords'
import type { Locale } from '../locale'
import { formatQuantity } from '../units'
import type { ListLine, ListSection } from './types'

export interface SerializeOptions {
  /** Units and the "not in store" keyword are written in this language. */
  locale: Locale
  /** Written as a `#` title line, e.g. from `resultTitle()`. */
  title?: string | null
}

/**
 * Writes the list in the format the AI reads (SPEC §5). Empty sections are
 * left out. `parseList(serializeList(x))` gives back the same lines.
 */
export function serializeList(sections: readonly ListSection[], options: SerializeOptions): string {
  const out: string[] = []
  if (options.title) out.push(`# ${oneLine(options.title)}`)
  for (const section of sections) {
    if (section.lines.length === 0) continue
    out.push(`## ${oneLine(section.name)}`)
    for (const line of section.lines) out.push(serializeLine(line, options.locale))
  }
  return out.join('\n')
}

export function serializeLine(line: ListLine, locale: Locale): string {
  let text = `- [${line.status === 'taken' ? 'x' : ' '}] ${oneLine(line.name)}`
  if (line.quantity !== null && line.unit !== null) text += ` ${formatQuantity(line.quantity, line.unit, locale)}`
  if (line.note) text += ` — ${oneLine(line.note)}`
  // The keyword always goes last, so a note never hides it (SPEC §5).
  if (line.status === 'unavailable') text += ` — ${NOT_IN_STORE[locale]}`
  return text
}

/** `Shopping result · 2026-11-29`. `date` is a local calendar date (YYYY-MM-DD). */
export function resultTitle(locale: Locale, date: string): string {
  return `${RESULT_TITLE[locale]} · ${date}`
}

function oneLine(text: string): string {
  return text.replace(/\s+/gu, ' ').trim()
}
