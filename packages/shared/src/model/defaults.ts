import type { Locale } from '../locale'
import type { Id, Section } from './schemas'

/** SPEC §4 default sections. The last one is the fallback. */
export const DEFAULT_SECTION_NAMES: Readonly<Record<Locale, readonly string[]>> = {
  en: [
    'Produce',
    'Bakery',
    'Dairy & eggs',
    'Meat & fish',
    'Pantry',
    'Frozen',
    'Drinks',
    'Snacks & sweets',
    'Household',
    'Other',
  ],
  ru: [
    'Овощи и фрукты',
    'Хлеб и выпечка',
    'Молочное и яйца',
    'Мясо и рыба',
    'Бакалея',
    'Заморозка',
    'Напитки',
    'Сладкое и снеки',
    'Бытовая химия',
    'Другое',
  ],
}

export function defaultSections(locale: Locale, newId: () => Id): Section[] {
  const names = DEFAULT_SECTION_NAMES[locale]
  return names.map((name, index) => ({
    id: newId(),
    name,
    sort_order: index,
    is_fallback: index === names.length - 1,
  }))
}
