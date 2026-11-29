import type { Item, Locale, Op, Product, ProductAlias, Section, Trip } from '@kitchen-list/shared'
import type { DBSchema } from 'idb'

export const DB_NAME = 'kitchen-list'
/** Bump with a migration in migrations.ts whenever the store layout changes (CLAUDE.md). */
export const SCHEMA_VERSION = 1
/** SPEC §4: with sync disabled, keep the last 500 ops. */
export const OP_LOG_LIMIT = 500

export type StoredOp = Op & { synced: boolean }

/** Per-device settings. Not list state, so not part of the op log or of backups. */
export interface DeviceMeta {
  device_id: string
  /** null: follow the browser language. */
  locale: Locale | null
  first_run_at: string
  last_backup_at: string | null
  backup_reminder_dismissed_at: string | null
  install_snoozed_until: string | null
  persist_requested: boolean
}

export interface KitchenListSchema extends DBSchema {
  sections: { key: string; value: Section }
  products: { key: string; value: Product }
  product_aliases: { key: string; value: ProductAlias; indexes: { alias_norm: string; product_id: string } }
  items: { key: string; value: Item; indexes: { product_id: string; trip_id: string } }
  trips: { key: string; value: Trip }
  ops: { key: string; value: StoredOp; indexes: { client_ts: string } }
  meta: { key: string; value: DeviceMeta }
}

export const STATE_STORES = ['sections', 'products', 'product_aliases', 'items', 'trips'] as const
