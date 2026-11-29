import { z } from '@kitchen-list/shared'
import { reactive } from 'vue'
import { HASH_IMPORT_MAX_BYTES } from '@/config'

const PREFIX = '#import='
const ImportTextSchema = z.string().trim().min(1)

export type HashImport = { kind: 'none' } | { kind: 'ok'; text: string } | { kind: 'invalid' }

/** `/#import=<base64url(utf-8 markdown)>` (SPEC §5 URL import). */
export function encodeImportHash(markdown: string): string {
  const bytes = new TextEncoder().encode(markdown)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return PREFIX + btoa(binary).replace(/\+/gu, '-').replace(/\//gu, '_').replace(/=+$/u, '')
}

export function decodeImportHash(hash: string): HashImport {
  if (!hash.startsWith(PREFIX)) return { kind: 'none' }
  const encoded = hash.slice(PREFIX.length)
  // base64 of 8 KB is ~10.9 KB; reject anything longer before decoding.
  if (encoded.length > Math.ceil((HASH_IMPORT_MAX_BYTES * 4) / 3) + 4) return { kind: 'invalid' }
  try {
    const base64 = encoded.replace(/-/gu, '+').replace(/_/gu, '/')
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
    if (binary.length > HASH_IMPORT_MAX_BYTES) return { kind: 'invalid' }
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const parsed = ImportTextSchema.safeParse(text)
    return parsed.success ? { kind: 'ok', text: parsed.data } : { kind: 'invalid' }
  } catch {
    return { kind: 'invalid' }
  }
}

/** Text handed to the import screen by a hash link. Reactive, so an open import screen picks it up. */
export const pendingImport = reactive<{ text: string | null; fromLink: boolean; invalidLink: boolean }>({
  text: null,
  fromLink: false,
  invalidLink: false,
})

/**
 * Called from a router guard, so it sees both the first load and in-app hash
 * changes. Returns true when the hash was an import link; the guard then
 * redirects to /import with `replace`, which drops the hash from history.
 * The fragment never reaches the hosting server.
 */
export function takeHashImport(hash: string): boolean {
  const result = decodeImportHash(hash)
  if (result.kind === 'none') return false
  if (result.kind === 'ok') {
    pendingImport.text = result.text
    pendingImport.fromLink = true
  } else {
    pendingImport.invalidLink = true
  }
  return true
}
