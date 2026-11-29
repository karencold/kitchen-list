import { describe, expect, it } from 'vitest'
import { decodeImportHash, encodeImportHash } from './hashImport'

describe('URL hash import', () => {
  it('round-trips UTF-8 markdown through base64url', () => {
    const text = '## Молочное\n- [ ] Молоко 1 л — «свежее» 🥛\n- [ ] Eggs 10'
    const hash = encodeImportHash(text)
    expect(hash).toMatch(/^#import=[A-Za-z0-9_-]+$/u)
    expect(decodeImportHash(hash)).toEqual({ kind: 'ok', text })
  })

  it('ignores other hashes', () => {
    expect(decodeImportHash('')).toEqual({ kind: 'none' })
    expect(decodeImportHash('#settings')).toEqual({ kind: 'none' })
  })

  it('rejects damaged, empty, non-UTF-8 and oversized payloads', () => {
    expect(decodeImportHash('#import=%%%')).toEqual({ kind: 'invalid' })
    expect(decodeImportHash(encodeImportHash('   '))).toEqual({ kind: 'invalid' })
    expect(decodeImportHash(`#import=${btoa('\xff\xfe')}`)).toEqual({ kind: 'invalid' })
    expect(decodeImportHash(encodeImportHash('x'.repeat(8 * 1024)))).toMatchObject({ kind: 'ok' })
    expect(decodeImportHash(encodeImportHash('x'.repeat(8 * 1024 + 1)))).toEqual({ kind: 'invalid' })
  })
})
