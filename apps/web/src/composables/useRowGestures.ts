import { useEventListener } from '@vueuse/core'
import { ref, type Ref } from 'vue'
import { haptic } from '@/lib/platform'

/** SPEC §6 / CLAUDE.md: ignore swipes that start this close to the screen edge (system back gestures). */
const EDGE_PX = 24
/** Movement before we decide between a horizontal swipe and a vertical scroll. */
const LOCK_PX = 10
const SWIPE_PX = 72
const LONG_PRESS_MS = 500

export interface RowGestureHandlers {
  onTap: () => void
  onSwipeLeft: () => void
  onLongPress: () => void
}

/**
 * Tap, swipe left and long press on one list row, with pointer events.
 * The row uses `touch-action: pan-y`, so vertical scrolling stays with the
 * browser (which then cancels the pointer) and horizontal moves come to us.
 *
 * A tap that starts on an element marked `data-row-menu` (the ⋮ button) is not
 * reported as a tap: that button handles its own click, keyboard included.
 * Swipes and long presses still work from there.
 */
export function useRowGestures(target: Ref<HTMLElement | null>, handlers: RowGestureHandlers) {
  const offset = ref(0)
  let start: { x: number; y: number; id: number; nearEdge: boolean; onMenu: boolean } | null = null
  let mode: 'undecided' | 'swipe' | 'scroll' = 'undecided'
  let timer: ReturnType<typeof setTimeout> | undefined
  let longPressed = false

  function longPress() {
    if (longPressed) return
    longPressed = true
    haptic(15)
    handlers.onLongPress()
  }

  function reset() {
    clearTimeout(timer)
    start = null
    mode = 'undecided'
    offset.value = 0
  }

  useEventListener(target, 'pointerdown', (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return
    const width = window.innerWidth
    start = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      nearEdge: event.clientX < EDGE_PX || event.clientX > width - EDGE_PX,
      onMenu: event.target instanceof Element && event.target.closest('[data-row-menu]') !== null,
    }
    mode = 'undecided'
    longPressed = false
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (start && mode === 'undecided') longPress()
    }, LONG_PRESS_MS)
  })

  useEventListener(target, 'pointermove', (event: PointerEvent) => {
    if (!start || event.pointerId !== start.id || longPressed) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (mode === 'undecided' && Math.hypot(dx, dy) > LOCK_PX) {
      clearTimeout(timer)
      mode = !start.nearEdge && dx < 0 && Math.abs(dx) > Math.abs(dy) ? 'swipe' : 'scroll'
      if (mode === 'swipe') target.value?.setPointerCapture(event.pointerId)
    }
    if (mode === 'swipe') offset.value = Math.max(-160, Math.min(0, dx))
  })

  useEventListener(target, 'pointerup', (event: PointerEvent) => {
    if (!start || event.pointerId !== start.id) return
    clearTimeout(timer)
    if (!longPressed) {
      if (mode === 'swipe' && offset.value <= -SWIPE_PX) {
        haptic()
        handlers.onSwipeLeft()
      } else if (mode === 'undecided' && !start.onMenu) {
        haptic()
        handlers.onTap()
      }
    }
    reset()
  })

  useEventListener(target, 'pointercancel', reset)

  // Right click, Shift+F10, or the OS long-press menu: open the editor instead.
  useEventListener(target, 'contextmenu', (event: Event) => {
    event.preventDefault()
    clearTimeout(timer)
    longPress()
    reset()
  })

  return { offset }
}
