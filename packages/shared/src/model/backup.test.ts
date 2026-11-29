import { describe, expect, it } from 'vitest'
import { Harness } from '../../test/harness'
import { createBackup, readBackup } from './backup'
import { stateProblems } from './integrity'
import type { State } from './schemas'

function sampleState(): State {
  const h = new Harness().seed()
  h.import('## Dairy & eggs\n- [ ] Milk 1 l\n## Spices\n- [ ] Pepper — black')
  h.dispatch({ type: 'item.set_status', payload: { id: h.item('Milk').id, status: 'taken', trip_id: 't' } })
  h.dispatch({ type: 'trip.finish', payload: { trip_id: 't' } })
  return h.state
}

describe('backup', () => {
  it('export → JSON → import gives an identical state', () => {
    const state = sampleState()
    const text = JSON.stringify(createBackup(state, '2026-11-29T12:00:00.000Z'))
    const result = readBackup(text)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.backup.state).toEqual(state)
  })

  it('rejects text that is not JSON, not a backup, or malformed', () => {
    expect(readBackup('{oops')).toMatchObject({ ok: false, error: 'not_json' })
    expect(readBackup('{"hello":1}')).toMatchObject({ ok: false, error: 'not_a_backup' })
    const broken = structuredClone(createBackup(sampleState(), '2026-11-29T12:00:00.000Z'))
    const firstItem = Object.values(broken.state.items)[0]!
    ;(firstItem as { quantity: unknown }).quantity = 'lots'
    expect(readBackup(JSON.stringify(broken))).toMatchObject({ ok: false, error: 'invalid' })
  })

  it('rejects a backup whose entities do not fit together', () => {
    const backup = structuredClone(createBackup(sampleState(), '2026-11-29T12:00:00.000Z'))
    const product = Object.values(backup.state.products)[0]!
    product.section_id = 'missing'
    const result = readBackup(JSON.stringify(backup))
    expect(result).toMatchObject({ ok: false, error: 'invalid' })
    if (!result.ok) expect(result.details.join(' ')).toContain('unknown section')
  })
})

describe('stateProblems', () => {
  it('reports a missing or duplicated fallback and duplicate aliases', () => {
    const state = structuredClone(sampleState())
    for (const section of Object.values(state.sections)) section.is_fallback = false
    const alias = Object.values(state.aliases)[0]!
    state.aliases.dup = { ...alias, id: 'dup' }
    const problems = stateProblems(state)
    expect(problems.some((p) => p.includes('exactly one fallback'))).toBe(true)
    expect(problems.some((p) => p.includes('already used'))).toBe(true)
  })
})
