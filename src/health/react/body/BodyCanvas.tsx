import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getBodyViewer } from '../../body/bodyViewer'
import type { BodyPin, BodyViewer, RegionLook, ViewRegion } from '../../body/bodyViewer'
import { haptics } from '../../core/haptics'
import { prefersReducedMotion } from '../../core/util'
import './body.css'

/**
 * The 3D body, in a box. Making a WebGL context is slow and the browser only allows a few, so the viewer is made once (when the body is
 * first shown) and its canvas is moved into whichever `BodyCanvas` is on top: the preview on Home, or the full page opened over it. When
 * the page closes, the preview takes the canvas back. Every `BodyCanvas` that is mounted holds its own idea of how the body should look
 * (colours, labels, picked part); the one on top is the one that is applied.
 */
interface Claim {
  box: HTMLElement
  onPick: (region: ViewRegion | null) => void
  onPin: (region: ViewRegion) => void
  /** Tell the viewer how this body should look. `all` also re-aims the camera, as when this body has just taken the canvas. */
  apply: (all: boolean) => void
}

const claims: Claim[] = []
let introPlayed = false
/** The part the camera was last sent to, so a change of colours does not undo the way the person turned the body. */
let aimedAt: ViewRegion | null | undefined

function attach(viewer: BodyViewer) {
  const top = claims[claims.length - 1]
  if (!top) {
    viewer.host.remove()
    return
  }
  if (viewer.host.parentElement !== top.box) top.box.append(viewer.host)
  viewer.onPick((r) => top.onPick(r))
  viewer.onPin((r) => top.onPin(r))
  top.apply(true)
}

export interface BodyCanvasProps {
  looks: Partial<Record<ViewRegion, RegionLook>>
  pins?: BodyPin[]
  /** The part to fly to, or null for the whole body. */
  selected: ViewRegion | null
  /** A part was tapped (or its label); null when the tap was on empty space. */
  onPick: (region: ViewRegion | null) => void
  /** A glow was tapped (see `BodyPin.glow`). */
  onPin?: (region: ViewRegion) => void
  /** Turn the body slowly by itself, as in the tour. */
  rotate?: boolean
  /** Play the scan-line show the first time a body is on screen after the app opened. */
  intro?: boolean
  /** Sizes the box, for example `h-[clamp(260px,40vh,360px)]`. */
  className?: string
  /** What to say if there is no 3D on this device. */
  unavailableText?: string
  /** Controls drawn over the body. */
  children?: ReactNode
}

export function BodyCanvas({
  looks,
  pins = [],
  selected,
  onPick,
  onPin,
  rotate = false,
  intro = false,
  className = 'h-[clamp(300px,46vh,420px)]',
  unavailableText = 'The 3D view is not available on this device.',
  children,
}: BodyCanvasProps) {
  const box = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  // What this body should look like, read by the claim when it is, or becomes, the one on top.
  const want = useRef({ looks, pins, selected, onPick, onPin, rotate })
  const claim = useRef<Claim | null>(null)

  // Keep what is wanted up to date, and show it if this is the body on top.
  useEffect(() => {
    want.current = { looks, pins, selected, onPick, onPin, rotate }
    const c = claim.current
    if (c && claims[claims.length - 1] === c) c.apply(false)
  }, [looks, pins, selected, onPick, onPin, rotate])

  useEffect(() => {
    const el = box.current
    if (!el) return
    let gone = false
    const viewer = getBodyViewer(prefersReducedMotion)
    const c: Claim = {
      box: el,
      onPick: (r) => want.current.onPick(r),
      onPin: (r) => want.current.onPin?.(r),
      apply: (all) => {
        viewer.setLooks(want.current.looks)
        viewer.setPins(want.current.pins)
        viewer.setAutoRotate(want.current.rotate)
        if (all || aimedAt !== want.current.selected) {
          // The camera is about to move (not when a body has only just taken the canvas): in to a part, a firm tap and a light one as it lands;
          // back out to the whole body, one light tap.
          if (!all) {
            if (want.current.selected) {
              haptics.medium()
              window.setTimeout(() => haptics.tap(), 520)
            } else haptics.tap()
          }
          aimedAt = want.current.selected
          viewer.select(want.current.selected)
        }
      },
    }
    claim.current = c
    claims.push(c)
    attach(viewer)
    viewer.ready
      .then(() => {
        if (gone || !intro || introPlayed) return
        introPlayed = true
        viewer.playIntro()
      })
      .catch(() => {
        // No WebGL, or the model file did not load: say so, the other information on the page still works.
        if (!gone) setFailed(true)
      })
    return () => {
      gone = true
      const at = claims.indexOf(c)
      if (at >= 0) claims.splice(at, 1)
      claim.current = null
      attach(viewer)
    }
  }, [intro])

  return (
    <div className={`body-stage relative overflow-hidden ${className}`}>
      <div ref={box} className="absolute inset-0" />
      {failed && (
        <p role="status" className="absolute inset-0 m-0 grid place-content-center p-6 text-center text-ink-2">
          {unavailableText}
        </p>
      )}
      {children}
    </div>
  )
}
