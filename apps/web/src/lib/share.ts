import { ref } from 'vue'

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'manual'

/** Text to show in the manual-copy sheet when the clipboard is blocked. */
export const manualCopyText = ref<string | null>(null)

/**
 * Copies to the clipboard. Call it synchronously from the click handler:
 * iOS refuses clipboard writes once the user gesture has passed.
 */
export async function copyText(text: string): Promise<ShareOutcome> {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('no clipboard')
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    manualCopyText.value = text
    return 'manual'
  }
}

/**
 * The system share sheet when there is one, the clipboard otherwise (SPEC §5).
 * Like `copyText`, call it synchronously from the click handler.
 */
export async function shareOrCopy(text: string): Promise<ShareOutcome> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      // NotAllowedError and friends: fall back to the clipboard.
    }
  }
  return copyText(text)
}
