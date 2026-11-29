import type { Locale } from './locale'
import { normalizeName } from './normalize'

/**
 * Status keywords (SPEC §5). On import they are recognized in every language,
 * whatever the UI locale. A note segment must equal one of them after
 * normalizeName; a keyword inside a longer phrase does not count.
 */
export const STATUS_KEYWORDS: Readonly<Record<Locale, readonly string[]>> = {
  en: ['not in store', 'not available', 'out of stock'],
  ru: ['нет в магазине', 'нет в наличии', 'не было'],
}

/** The keyword the serializer writes for `unavailable`, in the UI locale. */
export const NOT_IN_STORE: Readonly<Record<Locale, string>> = {
  en: 'not in store',
  ru: 'нет в магазине',
}

/** Title of an exported trip result: `# <title> · <date>`. */
export const RESULT_TITLE: Readonly<Record<Locale, string>> = {
  en: 'Shopping result',
  ru: 'Итог покупок',
}

const STATUS_KEYWORD_SET: ReadonlySet<string> = new Set(
  Object.values(STATUS_KEYWORDS).flat().map(normalizeName),
)

const RESULT_TITLE_KEYS: readonly string[] = Object.values(RESULT_TITLE).map(normalizeName)

export function isStatusKeyword(text: string): boolean {
  return STATUS_KEYWORD_SET.has(normalizeName(text))
}

/** True if a heading starts with a result title in any language (as a whole word). */
export function startsWithResultTitle(text: string): boolean {
  const key = normalizeName(text)
  return RESULT_TITLE_KEYS.some((title) => key === title || key.startsWith(`${title} `))
}
