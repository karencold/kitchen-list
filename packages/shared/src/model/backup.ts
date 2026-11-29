import { z } from '../zod'
import { stateProblems } from './integrity'
import { StateShapeSchema, TimestampSchema, type State } from './schemas'

export const BACKUP_APP_ID = 'kitchen-list'
export const BACKUP_FORMAT_VERSION = 1

export const BackupSchema = z.object({
  app: z.literal(BACKUP_APP_ID),
  format_version: z.literal(BACKUP_FORMAT_VERSION),
  exported_at: TimestampSchema,
  state: StateShapeSchema,
})

export type Backup = z.infer<typeof BackupSchema>

export function createBackup(state: State, exportedAt: string): Backup {
  return { app: BACKUP_APP_ID, format_version: BACKUP_FORMAT_VERSION, exported_at: exportedAt, state }
}

export type BackupReadResult =
  | { ok: true; backup: Backup }
  | { ok: false; error: 'not_json' | 'not_a_backup' | 'invalid'; details: string[] }

/** Validates a backup file's text: JSON, then the schema, then cross-entity integrity. */
export function readBackup(text: string): BackupReadResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'not_json', details: [] }
  }
  if (typeof data !== 'object' || data === null || (data as { app?: unknown }).app !== BACKUP_APP_ID) {
    return { ok: false, error: 'not_a_backup', details: [] }
  }
  const parsed = BackupSchema.safeParse(data)
  if (!parsed.success) {
    return {
      ok: false,
      error: 'invalid',
      details: parsed.error.issues.slice(0, 5).map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    }
  }
  const problems = stateProblems(parsed.data.state)
  if (problems.length > 0) return { ok: false, error: 'invalid', details: problems.slice(0, 5) }
  return { ok: true, backup: parsed.data }
}
