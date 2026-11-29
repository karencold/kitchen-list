import { shallowRef } from 'vue'

export interface Toast {
  id: number
  message: string
  action?: { label: string; run: () => void }
}

/** One toast at a time: a new one replaces the current one. */
export const currentToast = shallowRef<Toast | null>(null)

let nextId = 1
let timer: ReturnType<typeof setTimeout> | undefined

export function showToast(message: string, options: { action?: Toast['action']; timeout?: number } = {}): void {
  const toast: Toast = { id: nextId++, message, ...(options.action ? { action: options.action } : {}) }
  currentToast.value = toast
  clearTimeout(timer)
  timer = setTimeout(() => dismissToast(toast.id), options.timeout ?? 3000)
}

export function dismissToast(id?: number): void {
  if (id === undefined || currentToast.value?.id === id) currentToast.value = null
}
