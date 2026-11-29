import { shallowRef } from 'vue'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Chromium's install prompt, captured at startup so the banner can offer it later. */
export const installPrompt = shallowRef<BeforeInstallPromptEvent | null>(null)

export function captureInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    installPrompt.value = event as BeforeInstallPromptEvent
  })
  window.addEventListener('appinstalled', () => {
    installPrompt.value = null
  })
}

export async function promptInstall(): Promise<boolean> {
  const event = installPrompt.value
  if (!event) return false
  await event.prompt()
  const choice = await event.userChoice
  installPrompt.value = null
  return choice.outcome === 'accepted'
}
