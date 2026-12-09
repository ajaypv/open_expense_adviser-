import { useCallback, useRef, type PointerEvent, type MouseEvent } from 'react'
import { haptics } from '../health/core/haptics'
import { useAppMode } from './appMode'

/** How far a finger must travel along a bar, and how much more sideways than up or down, for it to count as a swipe. */
export const SWIPE_MIN = 40
export const SWIPE_SLOPE = 1.5

export type SwipeDirection = 'left' | 'right'

/**
 * What to spread on a bar to hear swipes along it. `onSwipe` is told which way the finger went; the bar does not decide what it means.
 * A mouse is ignored (it has its own clicks), and the click that follows letting go after a swipe is swallowed so it cannot press the
 * button the finger ended on. Without `onSwipe` nothing is claimed, and the browser keeps every touch gesture.
 */
export function useBarSwipe(onSwipe?: (direction: SwipeDirection) => void) {
  const from = useRef<{ x: number; y: number } | null>(null)
  const swallow = useRef(false)

  const onPointerDown = useCallback(
    (e: PointerEvent) => {
      if (!onSwipe || e.pointerType === 'mouse') return
      from.current = { x: e.clientX, y: e.clientY }
    },
    [onSwipe],
  )
  const onPointerCancel = useCallback(() => {
    from.current = null
  }, [])
  const onPointerUp = useCallback(
    (e: PointerEvent) => {
      const start = from.current
      from.current = null
      if (!start || !onSwipe) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * SWIPE_SLOPE) return
      swallow.current = true
      window.setTimeout(() => (swallow.current = false), 120)
      onSwipe(dx < 0 ? 'left' : 'right')
    },
    [onSwipe],
  )
  const onClickCapture = useCallback((e: MouseEvent) => {
    if (!swallow.current) return
    e.preventDefault()
    e.stopPropagation()
  }, [])

  return {
    /** `touch-pan-y` leaves up and down to the browser while sideways is ours. */
    className: onSwipe ? 'touch-pan-y' : '',
    handlers: { onPointerDown, onPointerCancel, onPointerUp, onClickCapture },
  }
}

/**
 * A swipe along the bottom bar goes between Money and Health, laid out like the switch at the top: Money on the left, Health on the right.
 * The finger going left brings the one on the right (Health); going right brings Money back. At the end of the row nothing happens.
 */
export function useAppSwipe() {
  const { mode, setMode } = useAppMode()
  return useCallback(
    (direction: SwipeDirection) => {
      const next = direction === 'left' ? 'health' : 'money'
      if (next === mode) return
      haptics.select()
      setMode(next)
    },
    [mode, setMode],
  )
}
