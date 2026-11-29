import type { Locale } from '@kitchen-list/shared'
import { readonly, ref, watchEffect } from 'vue'
import { en } from './en'
import { ru } from './ru'

export type { Locale }
export type MessageKey = keyof typeof en
/** Every locale must define every key: a missing one fails typecheck. */
export type Messages = Record<MessageKey, string>
export type MessageParams = Record<string, string | number>

const dictionaries: Record<Locale, Messages> = { en, ru }

/** SPEC §4: a language starting with `ru` → ru, otherwise en. */
export function detectLocale(language?: string): Locale {
  const lang = language ?? (typeof navigator === 'undefined' ? '' : navigator.language)
  return lang.toLowerCase().startsWith('ru') ? 'ru' : 'en'
}

const current = ref<Locale>(detectLocale())

if (typeof document !== 'undefined') {
  watchEffect(() => {
    document.documentElement.lang = current.value
  })
}

export function setLocale(locale: Locale): void {
  current.value = locale
}

export function getLocale(): Locale {
  return current.value
}

/** Replaces `{name}` placeholders; unknown placeholders are left as they are. */
export function interpolate(template: string, params?: MessageParams): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  )
}

export function t(key: MessageKey, params?: MessageParams): string {
  return interpolate(dictionaries[current.value][key], params)
}

export function useI18n() {
  return { t, locale: readonly(current), setLocale }
}
