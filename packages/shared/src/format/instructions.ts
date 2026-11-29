import type { Locale } from '../locale'

/** SPEC §5 «Скопировать инструкцию для ИИ». Keep in sync with the parser's rules. */
const TEMPLATES: Record<Locale, string> = {
  en: `When I ask for a shopping list, reply with ONLY a markdown checklist in this exact format, no other text:

## <Section>
- [ ] <Product> <quantity> <unit> — <optional note>

Rules:
- Use only these sections, in this order: {sections}. If nothing fits, use "{fallback}".
- Product names: short, generic, in {language}, singular or plural as on a typical shopping list; no brands unless I ask.
- Units: g, kg, ml, l, pcs. Omit quantity if unknown.
- Merge duplicates.

When I paste a shopping result in the same format:
- [x] = bought; "[ ] … — not in store" = unavailable; plain [ ] = not bought yet.
- Suggest substitutes for unavailable items if relevant, and keep not-bought items for next time.`,
  ru: `Когда я прошу список покупок, отвечай ТОЛЬКО markdown-чеклистом в точно таком формате, без другого текста:

## <Отдел>
- [ ] <Продукт> <количество> <единица> — <необязательная заметка>

Правила:
- Используй только эти отделы, в этом порядке: {sections}. Если ничего не подходит, используй «{fallback}».
- Названия продуктов: короткие, общие, на русском, в той форме, как обычно пишут в списке покупок; без брендов, если я не прошу.
- Единицы: г, кг, мл, л, шт. Если количество неизвестно, не указывай его.
- Объединяй повторы.

Когда я вставляю итог покупок в том же формате:
- [x] = куплено; «[ ] … — нет в магазине» = не было в наличии; просто [ ] = ещё не куплено.
- Предложи замены для того, чего не было, если это уместно, и сохрани некупленное на следующий раз.`,
}

const LANGUAGE_NAMES: Record<Locale, string> = { en: 'English', ru: 'русском' }

const QUOTE: Record<Locale, (name: string) => string> = {
  en: (name) => `"${name}"`,
  ru: (name) => `«${name}»`,
}

export interface InstructionInput {
  /** Section names in the user's current order. */
  sections: readonly string[]
  fallback: string
  locale: Locale
}

export function buildAiInstructions({ sections, fallback, locale }: InstructionInput): string {
  const list = sections.map(QUOTE[locale]).join(', ')
  return TEMPLATES[locale]
    .replace('{sections}', list)
    .replace('{fallback}', fallback)
    .replace('{language}', LANGUAGE_NAMES[locale])
}
