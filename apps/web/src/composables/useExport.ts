import { useI18n } from '@/i18n'
import { copyText, shareOrCopy, type ShareOutcome } from '@/lib/share'
import { useListStore } from '@/stores/list'
import { showToast } from './useToast'

/**
 * Export actions with their toasts (SPEC §5). Each builds its text synchronously
 * and calls share/clipboard right away, inside the user's tap.
 */
export function useExport() {
  const store = useListStore()
  const { t } = useI18n()

  function confirm(outcome: Promise<ShareOutcome>) {
    void outcome.then((result) => {
      if (result === 'copied') showToast(t('common.copied'))
    })
  }

  return {
    copyList() {
      const text = store.listText()
      if (!text) {
        showToast(t('menu.listEmpty'))
        return
      }
      confirm(shareOrCopy(text))
    },
    copyResult(tripId: string) {
      confirm(shareOrCopy(store.resultText(tripId)))
    },
    copyInstructions() {
      confirm(copyText(store.instructionsText()))
    },
  }
}
