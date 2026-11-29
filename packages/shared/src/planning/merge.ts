import type { ItemFields } from '../model/schemas'
import { roundBase } from '../units'

export interface IncomingFields extends ItemFields {
  /** The line as written; appended to the note when units can't be summed. */
  raw: string
}

/**
 * SPEC §5 rule 5. Returns the merged fields, or null when nothing changes.
 * - no quantity + x → x
 * - x + no quantity → x (unchanged)
 * - neither has one → unchanged
 * - same base unit → sum
 * - different base units → keep, append the raw text to the note with `; `
 */
export function mergeFields(existing: ItemFields, incoming: IncomingFields): ItemFields | null {
  if (incoming.quantity === null || incoming.unit === null) return null
  if (existing.quantity === null || existing.unit === null) {
    return { ...existing, quantity: incoming.quantity, unit: incoming.unit }
  }
  if (existing.unit === incoming.unit) {
    return { ...existing, quantity: roundBase(existing.quantity + incoming.quantity) }
  }
  const raw = incoming.raw.trim()
  return { ...existing, note: existing.note ? `${existing.note}; ${raw}` : raw }
}
