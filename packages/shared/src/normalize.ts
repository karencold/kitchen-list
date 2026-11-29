const PUNCTUATION_EXCEPT_PERCENT = /(?!%)\p{P}/gu
const WHITESPACE = /\s+/gu

/**
 * Matching key for product aliases and section names (SPEC §4):
 * NFC → lowercase → ё→е → punctuation (except %) → space → collapse whitespace → trim.
 *
 * NFC comes first so that "ё" typed as "е" + U+0308 (common on macOS/iOS copy)
 * matches the precomposed letter.
 */
export function normalizeName(input: string): string {
  return input
    .normalize('NFC')
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(PUNCTUATION_EXCEPT_PERCENT, ' ')
    .replace(WHITESPACE, ' ')
    .trim()
}
