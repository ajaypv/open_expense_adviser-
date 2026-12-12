import { useCallback, useEffect, useRef } from 'react'

/**
 * The Line Sidebar's proximity effect: every item has a number from 0 to 1 (`--effect`) that one animation loop eases toward a target, so the
 * shift, the colour and the marker all move together with no CSS transitions to stagger. The target comes from how close an item is to a focal
 * line: the pointer while a mouse hovers the list, and otherwise the middle of the list, which is what a finger scrolling it looks at.
 * The picked item stays at 1.
 */
export function useProximity({ radius = 100, smoothing = 100, calm = false }: { radius?: number; smoothing?: number; calm?: boolean }) {
  const list = useRef<HTMLElement | null>(null)
  const items = useRef<(HTMLElement | null)[]>([])
  const targets = useRef<number[]>([])
  const current = useRef<number[]>([])
  const raf = useRef<number | null>(null)
  const last = useRef(0)
  const pointer = useRef<number | null>(null)
  const active = useRef<number | null>(null)
  const settings = useRef({ smoothing, calm })
  settings.current = { smoothing, calm }

  const frame = useCallback((now: number) => {
    const dt = Math.min((now - last.current) / 1000, 0.05)
    last.current = now
    const k = settings.current.calm ? 1 : 1 - Math.exp(-dt / (Math.max(settings.current.smoothing, 1) / 1000))
    let moving = false
    items.current.forEach((el, i) => {
      if (!el) return
      const target = Math.max(targets.current[i] ?? 0, active.current === i ? 1 : 0)
      const cur = current.current[i] ?? 0
      const next = cur + (target - cur) * k
      const settled = Math.abs(target - next) < 0.0015
      const value = settled ? target : next
      current.current[i] = value
      el.style.setProperty('--effect', value.toFixed(4))
      if (!settled) moving = true
    })
    raf.current = moving ? requestAnimationFrame(frame) : null
  }, [])

  /** Start the loop if it is idle. A loop already running is left alone, so its clock is never reset by a burst of scroll events. */
  const run = useCallback(() => {
    if (raf.current != null) return
    last.current = performance.now()
    raf.current = requestAnimationFrame(frame)
  }, [frame])

  const aim = useCallback(() => {
    const el = list.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const y = pointer.current ?? rect.top + rect.height / 2
    items.current.forEach((node, i) => {
      if (!node) return
      const r = node.getBoundingClientRect()
      const p = Math.max(0, 1 - Math.abs(y - (r.top + r.height / 2)) / radius)
      targets.current[i] = p * p * (3 - 2 * p)
    })
    run()
  }, [radius, run])

  useEffect(
    () => () => {
      if (raf.current != null) cancelAnimationFrame(raf.current)
      raf.current = null
    },
    [],
  )

  return {
    list,
    item: (i: number) => (node: HTMLElement | null) => {
      items.current[i] = node
    },
    setActive: (i: number | null) => {
      active.current = i
      run()
    },
    aim,
    /** Only a mouse follows the pointer. A touch that starts scrolling is cancelled by the browser, so touches use the middle of the list. */
    onPointerMove: (e: { clientY: number; pointerType: string }) => {
      pointer.current = e.pointerType === 'mouse' ? e.clientY : null
      aim()
    },
    onPointerLeave: () => {
      pointer.current = null
      aim()
    },
  }
}
