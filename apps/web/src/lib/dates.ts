import type { Locale } from '@kitchen-list/shared'

const pad = (value: number) => String(value).padStart(2, '0')

/** Local calendar date, YYYY-MM-DD (used in the result title and backup file names). */
export function localDate(iso: string): string {
  const date = new Date(iso)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function formatDateTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso))
}

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 86_400_000).toISOString()
}

export function daysSince(iso: string, now: string): number {
  return (Date.parse(now) - Date.parse(iso)) / 86_400_000
}
