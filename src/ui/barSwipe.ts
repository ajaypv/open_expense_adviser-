import { useCallback, useRef, type MouseEvent, type TouchEvent } from 'react'
import { haptics } from '../health/core/haptics'
import { useAppMode, useEnabledModes } from './appMode'

/** How far a finger must travel along a bar, and how much more sideways than up or down, for it to count as a swipe. */
export const SWIPE_MIN = 40
export const SWIPE_SLOPE = 1.5

export type SwipeDirection = 'left' | 'right'

/**
 * What to spread on a bar to hear swipes along it. `onSwipe` is told which way the finger went; the bar does not decide what it means.
 * It reads plain touch events, not pointer events: the tabs inside a bar are a scrolling strip, and on a phone the browser takes a sideways
 * drag over them for scrolling and cancels the pointer, but it still reports where the finger started and where it lifted. The click that
 * follows letting go after a swipe is swallowed so it cannot press the button the finger ended on. Without `onSwipe` nothing is claimed.
 */
export function useBarSwipe(onSwipe?: (direction: SwipeDirection) => void) {
  const from = useRef<{ x: number; y: number } | null>(null)
  const swallow = useRef(false)

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      const t = e.touches[0]
      from.current = onSwipe && e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null
    },
    [onSwipe],
  )
  const onTouchCancel = useCallback(() => {
    from.current = null
  }, [])
  const onTouchEnd = useCallback(
    (e: TouchEvent) => {
      const start = from.current
      from.current = null
      const t = e.changedTouches[0]
      if (!start || !onSwipe || !t) return
      const dx = t.clientX - start.x
      const dy = t.clientY - start.y
      if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * SWIPE_SLOPE) return
      swallow.current = true
      window.setTimeout(() => (swallow.current = false), 400)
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
    /** Up and down stay the browser's, sideways is ours, on the bar and on everything inside it. */
    className: onSwipe ? 'touch-pan-y [&_*]:touch-pan-y' : '',
    handlers: { onTouchStart, onTouchEnd, onTouchCancel, onClickCapture },
  }
}

/**
 * A swipe along the bottom bar goes along the switch at the top: Money, Health, Connect, left to right.
 * The finger going left brings the one on the right; going right brings the one on the left. At the end of the row nothing happens.
 */
export function useAppSwipe() {
  const { mode, setMode } = useAppMode()
  const modes = useEnabledModes()
  return useCallback(
    (direction: SwipeDirection) => {
      const next = modes[modes.indexOf(mode) + (direction === 'left' ? 1 : -1)]
      if (!next) return
      haptics.select()
      setMode(next)
    },
    [mode, modes, setMode],
  )
}
