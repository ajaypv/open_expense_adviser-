import { useEffect, useRef, useState, type ReactNode } from 'react'
import LaserFlow from '@/components/LaserFlow'
import { pageIsDark } from '../../kit/RaysBackdrop'

/** Nudge (px) from the middle of the small figure to the beam. The figure turns on the spot, so its middle is the middle of its box. */
const FEET = 0

/** Fades the light out at the top and down both sides, so it has no hard edge where the page ends or the box is cut off. */
const FADE = (() => {
  const mask = 'linear-gradient(to bottom, transparent, #000 14px), linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)'
  return { maskImage: mask, WebkitMaskImage: mask, maskComposite: 'intersect', WebkitMaskComposite: 'source-in' } as const
})()

/** Whether the page is dark right now, following the theme set in Settings (or the phone's, when it is left on automatic) as it changes. */
export function useDark() {
  const [dark, setDark] = useState(pageIsDark)
  useEffect(() => {
    const read = () => setDark(pageIsDark())
    const mo = new MutationObserver(read)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] })
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
    mq?.addEventListener?.('change', read)
    read()
    return () => {
      mo.disconnect()
      mq?.removeEventListener?.('change', read)
    }
  }, [])
  return dark
}

/**
 * A beam of light that comes down into it from the body at the top of Home and lands on the summary card ("How you are doing"),
 * spreading along its top edge and spilling over its corners, as in the LaserFlow demo. There is no panel round it: the light is drawn on the
 * page itself, as light on a dark page and as ink on a light one, following the theme chosen in Settings. It is drawn behind the card, which
 * is solid, so the words on it are never lit over. The beam's place across the panel is found from the body (the open 3D card or
 * the small figure beside the tabs, by `data-home-hero` and `data-beam-source`), and follows it as the page changes. Where there is no WebGL
 * (or no observers, as in the tests) there is only the card. With a `lead` the space above the card holds it (kept clear of the beam on the right).
 */
export function BeamStage({ label, lead, children }: { label: string; /** Something drawn in the space the light comes down through, above the card (Home's line of the day). It sets the height of that space. */ lead?: ReactNode; children: ReactNode }) {
  const own = useRef<HTMLElement | null>(null)
  const card = useRef<HTMLDivElement | null>(null)
  const lane = useRef<HTMLDivElement | null>(null)
  const [beam, setBeam] = useState(0.5)
  const [rise, setRise] = useState(0)
  const dark = useDark()
  // On a light page the beam takes the body's own colour from the app's tokens (`--h-body`), not one picked for it, so it matches the figure.
  const ink = (typeof document !== 'undefined' && getComputedStyle(document.querySelector('.health-root') ?? document.documentElement).getPropertyValue('--h-activity').trim()) || '#1f9d62'
  const usable = typeof ResizeObserver !== 'undefined' && typeof IntersectionObserver !== 'undefined'

  useEffect(() => {
    const stage = own.current
    if (!usable || !stage) return undefined
    let watched: Element | null = null
    const measure = () => {
      // The open body is a card; minimised, it is a small figure and the card has no height. Whichever is on show is the source.
      const src = [...document.querySelectorAll('[data-home-hero],[data-beam-source]')].find((x) => x.getBoundingClientRect().height > 30) ?? null
      if (src !== watched) {
        if (watched) ro.unobserve(watched)
        if (src) ro.observe(src)
        watched = src
      }
      const frame = stage.getBoundingClientRect()
      if (!src || !frame.width) return
      // Across: the middle of the figure itself (the 3D canvas), not of the card it sits in.
      const fig = src.querySelector('canvas')?.getBoundingClientRect()
      const at = fig && fig.width ? fig : src.getBoundingClientRect()
      // Measured across the box the light is drawn in (wider than the stage, to leave room for the spill), so the beam is under the figure to the pixel.
      const box = lane.current?.getBoundingClientRect() ?? frame
      const next = Math.min(0.98, Math.max(0.02, Math.round(((at.left + at.width / 2 + (src.matches('[data-beam-source]') ? FEET : 0) - box.left) / box.width) * 10000) / 10000))
      setBeam((b) => (b === next ? b : next))
      // Up: the light starts at the feet of the figure, so it reads as coming out of the body and not out of thin air.
      // Only from the small figure beside the tabs: from the open body card it would cross the buttons and words in between.
      const up = src.matches('[data-beam-source]') ? Math.max(0, Math.round(frame.top - at.bottom) + 6) : 0
      setRise((r) => (r === up ? r : up))
    }
    const ro = new ResizeObserver(measure)
    ro.observe(stage)
    measure()
    window.addEventListener('resize', measure)
    // The body can open or close without this panel changing size, so look again now and then.
    const tick = window.setInterval(() => { if (!document.hidden) measure() }, 1500)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      window.clearInterval(tick)
    }
  }, [usable])

  return (
    <section ref={own} aria-label={label} className={`relative isolate mt-2 ${lead ? 'pt-3' : 'pt-24'}`}>
      {usable && (
        <div ref={lane} aria-hidden="true" className="pointer-events-none absolute -inset-x-5 bottom-0 -z-10" style={{ ...FADE, top: -rise }}>
          <LaserFlow
            surfaceRef={card}
            beamPosition={beam}
            color={dark ? '#3847ff' : ink}
            theme={dark ? 'dark' : 'light'}
            intensity={dark ? 1.8 : 4.6}
            beamWidth={1.5}
            flare={1.5}
            spread={1.5}
            spill={1}
            fog={dark ? 0.2 : 0.5}
            dust={1.6}
            streaks={1.5}
            dots={1}
            pulse={1.5}
            speed={1.2}
            mouseInteraction={false}
            dpr={1}
          />
        </div>
      )}
      {lead && <div className="mb-3 h-36 pr-14">{lead}</div>}
      <div ref={card} className="rounded-3xl">
        {children}
      </div>
    </section>
  )
}
