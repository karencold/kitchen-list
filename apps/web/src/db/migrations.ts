import type { IDBPDatabase } from 'idb'
import type { KitchenListSchema } from './schema'

/**
 * Runs inside `upgradeneeded`. Each block brings the database from version N-1
 * to N; never edit a block that has shipped, add a new one.
 */
export function runMigrations(db: IDBPDatabase<KitchenListSchema>, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore('sections', { keyPath: 'id' })
    db.createObjectStore('products', { keyPath: 'id' })
    const aliases = db.createObjectStore('product_aliases', { keyPath: 'id' })
    aliases.createIndex('alias_norm', 'alias_norm', { unique: true })
    aliases.createIndex('product_id', 'product_id')
    const items = db.createObjectStore('items', { keyPath: 'id' })
    items.createIndex('product_id', 'product_id')
    items.createIndex('trip_id', 'trip_id')
    db.createObjectStore('trips', { keyPath: 'id' })
    const ops = db.createObjectStore('ops', { keyPath: 'op_id' })
    ops.createIndex('client_ts', 'client_ts')
    db.createObjectStore('meta')
  }
}
