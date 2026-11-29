import type { Op, State } from '@kitchen-list/shared'
import type { KitchenDb } from './open'
import { OP_LOG_LIMIT, STATE_STORES, type DeviceMeta } from './schema'

const META_KEY = 'device'

function byId<T extends { id: string }>(rows: T[]): Record<string, T> {
  const out: Record<string, T> = {}
  for (const row of rows) out[row.id] = row
  return out
}

export async function loadState(db: KitchenDb): Promise<State> {
  const tx = db.transaction(STATE_STORES, 'readonly')
  const [sections, products, aliases, items, trips] = await Promise.all([
    tx.objectStore('sections').getAll(),
    tx.objectStore('products').getAll(),
    tx.objectStore('product_aliases').getAll(),
    tx.objectStore('items').getAll(),
    tx.objectStore('trips').getAll(),
  ])
  await tx.done
  return {
    sections: byId(sections),
    products: byId(products),
    aliases: byId(aliases),
    items: byId(items),
    trips: byId(trips),
  }
}

interface WritableStore<T> {
  put(value: T): Promise<unknown>
  delete(key: string): Promise<unknown>
}

/**
 * Writes the difference between two records. The reducer keeps unchanged
 * entities (and whole collections) by identity, so this is a reference check.
 * Deletes go first: a replaced alias must free its unique `alias_norm` before
 * the new one is written.
 */
function writeDiff<T>(store: WritableStore<T>, prev: Record<string, T>, next: Record<string, T>, writes: Promise<unknown>[]) {
  if (prev === next) return
  for (const id of Object.keys(prev)) if (!(id in next)) writes.push(store.delete(id))
  for (const [id, value] of Object.entries(next)) if (prev[id] !== value) writes.push(store.put(value))
}

/** One transaction: the changed rows, the op, and pruning the op log (SPEC §4). */
export async function commitOp(db: KitchenDb, prev: State, next: State, op: Op, limit = OP_LOG_LIMIT): Promise<void> {
  const tx = db.transaction([...STATE_STORES, 'ops'], 'readwrite')
  const writes: Promise<unknown>[] = []
  writeDiff(tx.objectStore('sections'), prev.sections, next.sections, writes)
  writeDiff(tx.objectStore('products'), prev.products, next.products, writes)
  writeDiff(tx.objectStore('product_aliases'), prev.aliases, next.aliases, writes)
  writeDiff(tx.objectStore('items'), prev.items, next.items, writes)
  writeDiff(tx.objectStore('trips'), prev.trips, next.trips, writes)
  const ops = tx.objectStore('ops')
  writes.push(ops.put({ ...op, synced: false }))
  await Promise.all(writes)

  const count = await ops.count()
  if (count > limit) {
    let excess = count - limit
    let cursor = await ops.index('client_ts').openCursor()
    while (cursor && excess > 0) {
      await cursor.delete()
      excess -= 1
      cursor = await cursor.continue()
    }
  }
  await tx.done
}

export async function countOps(db: KitchenDb): Promise<number> {
  return db.count('ops')
}

export async function loadMeta(db: KitchenDb): Promise<DeviceMeta | null> {
  return (await db.get('meta', META_KEY)) ?? null
}

export async function saveMeta(db: KitchenDb, meta: DeviceMeta): Promise<void> {
  await db.put('meta', { ...meta }, META_KEY)
}
