import { onBeforeUnmount, watch } from 'vue'

/** Open sheets, bottom to top. Escape closes only the top one. */
const stack: symbol[] = []

function remove(layer: symbol) {
  const index = stack.indexOf(layer)
  if (index !== -1) stack.splice(index, 1)
}

export function useSheetLayer(isOpen: () => boolean) {
  const layer = Symbol('sheet')
  watch(
    isOpen,
    (open) => {
      remove(layer)
      if (open) stack.push(layer)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => remove(layer))
  return {
    isTop: () => stack[stack.length - 1] === layer,
    anyOpen: () => stack.length > 0,
  }
}
