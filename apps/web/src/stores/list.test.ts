import 'fake-indexeddb/auto'
import { parseList, readBackup, stateProblems } from '@kitchen-list/shared'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { openKitchenDb } from '@/db/open'
import { commitOp, countOps, loadState } from '@/db/repo'
import { setLocale } from '@/i18n'
import { useListStore } from './list'

let dbName = ''

beforeEach(() => {
  dbName = `kitchen-list-test-${Math.random()}`
  setActivePinia(createPinia())
  setLocale('en')
})

async function reopen() {
  setActivePinia(createPinia())
  const store = useListStore()
  await store.init({ dbName })
  return store
}

const noOptions = { includeChecked: false, excludedLines: new Set<number>() }

describe('list store + IndexedDB', () => {
  it('seeds default sections once, on the first run', async () => {
    const store = useListStore()
    await store.init({ dbName })
    expect(store.sections.map((s) => s.name)).toHaveLength(10)
    await store.flush()
    const again = await reopen()
    expect(again.sections.map((s) => s.id)).toEqual(store.sections.map((s) => s.id))
  })

  it('persists every op: reopening gives the identical state', async () => {
    const store = useListStore()
    await store.init({ dbName })
    store.confirmImport(parseList('## Dairy & eggs\n- [ ] Milk 1 l\n- [ ] Eggs 10\n## Spices\n- [ ] Pepper'), noOptions)
    expect(store.addText('eggs 2').kind).toBe('merge')
    const milk = store.groups[0]?.items[0]
    store.toggleTaken(milk!.id)
    store.finishTrip()
    store.addSection('Baby')
    await store.flush()

    const again = await reopen()
    expect(again.state).toEqual(store.state)
    expect(stateProblems(again.state)).toEqual([])
    expect(store.saveError).toBeNull()
  })

  it('reports the product name, not the typed text, when an add merges', async () => {
    const store = useListStore()
    await store.init({ dbName })
    expect(store.addText('Eggs 10')).toEqual({ kind: 'add', name: 'Eggs' })
    expect(store.addText('eggs 2')).toEqual({ kind: 'merge', name: 'Eggs' })
    expect(store.addText('EGGS')).toEqual({ kind: 'unchanged', name: 'Eggs' })
  })

  it('import undo is persisted too', async () => {
    const store = useListStore()
    await store.init({ dbName })
    const result = store.confirmImport(parseList('## Spices\n- [ ] Pepper\n- [ ] Salt'), noOptions)
    expect(result?.count).toBe(2)
    store.undoImport(result!.op)
    await store.flush()
    const again = await reopen()
    expect(again.isEmpty).toBe(true)
    expect(again.sections.map((s) => s.name)).not.toContain('Spices')
  })

  it('restoring a backup replaces everything and survives a reload', async () => {
    const store = useListStore()
    await store.init({ dbName })
    store.addText('Milk 1 l')
    const backup = store.backupJson()
    store.addText('Bread')
    store.deleteSection(store.sections[0]!.id)

    const read = readBackup(backup)
    expect(read.ok).toBe(true)
    if (read.ok) store.restoreBackup(read.backup.state)
    await store.flush()
    const again = await reopen()
    expect(again.state).toEqual(read.ok ? read.backup.state : null)
  })

  it('exports the list, the result and the instructions in the UI language', async () => {
    const store = useListStore()
    await store.init({ dbName })
    store.confirmImport(parseList('## Produce\n- [ ] Tomatoes 500 g\n- [ ] Dill'), noOptions)
    store.toggleUnavailable(store.groups[0]!.items[0]!.id)
    expect(store.listText()).toBe('## Produce\n- [ ] Tomatoes 500 g — not in store\n- [ ] Dill')
    expect(store.listText('ru')).toBe('## Produce\n- [ ] Tomatoes 500 г — нет в магазине\n- [ ] Dill')
    store.toggleTaken(store.groups[0]!.items[1]!.id)
    const tripId = store.finishTrip()!
    expect(store.resultText(tripId)).toMatch(/^# Shopping result · \d{4}-\d{2}-\d{2}\n## Produce\n- \[ \] Tomatoes 500 g — not in store\n- \[x\] Dill$/u)
    expect(store.instructionsText()).toContain('"Produce", "Bakery"')
  })

  it('keeps device settings apart from list state', async () => {
    const store = useListStore()
    await store.init({ dbName })
    await store.setLanguage('ru')
    const again = await reopen()
    expect(again.meta?.locale).toBe('ru')
    expect(again.meta?.device_id).toBe(store.meta?.device_id)
  })
})

describe('op log pruning', () => {
  it('keeps only the most recent ops', async () => {
    const store = useListStore()
    await store.init({ dbName })
    await store.flush()
    const db = await openKitchenDb(dbName)
    let state = await loadState(db)
    for (let i = 0; i < 12; i++) {
      const op = {
        op_id: `op-${i}`,
        // Later than the real seed op, so the seed is the oldest and goes first.
        client_ts: new Date(Date.UTC(2030, 0, 1, 12, 0, i)).toISOString(),
        type: 'section.rename' as const,
        payload: { id: store.sections[0]!.id, name: `Name ${i}` },
      }
      const next = { ...state, sections: { ...state.sections, [op.payload.id]: { ...state.sections[op.payload.id]!, name: op.payload.name } } }
      await commitOp(db, state, next, op, 5)
      state = next
    }
    expect(await countOps(db)).toBe(5)
    const remaining = (await db.getAll('ops')).map((op) => op.op_id).sort()
    expect(remaining).toEqual(['op-10', 'op-11', 'op-7', 'op-8', 'op-9'])
  })
})
