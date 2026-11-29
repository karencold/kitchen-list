import { openDB, type IDBPDatabase } from 'idb'
import { runMigrations } from './migrations'
import { DB_NAME, SCHEMA_VERSION, type KitchenListSchema } from './schema'

export type KitchenDb = IDBPDatabase<KitchenListSchema>

export function openKitchenDb(name: string = DB_NAME): Promise<KitchenDb> {
  return openDB<KitchenListSchema>(name, SCHEMA_VERSION, {
    upgrade(db, oldVersion) {
      runMigrations(db, oldVersion)
    },
    blocking(_currentVersion, _blockedVersion, event) {
      // A newer version of the app wants to upgrade the database: let it.
      ;(event.target as IDBDatabase).close()
    },
  })
}
