import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
// import { Users } from 'lucide-react' // for the Gather icon, hidden for now
// import { Map as MapIcon } from 'lucide-react' // for the Streets icon, now the Map tab
import { MapPin, Radar, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/motion/button/base'
import { Tabs, TabsList, TabsTrigger } from '../components/motion/tabs'
import { haptics } from '../health/core/haptics'
import { sounds } from '../health/core/sounds'
import { type Person } from './data'
import { useConnect, type Radius } from './store'
import { InterestTag, PersonAvatar } from './ui'
import { WaveButton } from './WaveButton'

const RADII: Radius[] = [1, 3, 5]

/** Leave room for readable labels and the selected portrait's halo. */
const radiusOf = (p: Person) => 8.5 + ((Math.max(60, Math.min(100, p.fit)) - 60) / 40) * 4.5

/** The map drawn on the page: a field of 100 wide and 112 tall (the field's shape), you at the centre, the streets as lines that draw in one by one. */
const VIEW_H = 112
const CENTRE = { x: 50, y: 54 }
const REACH = 0.4
/** The room a pin takes on the map, with its name and distance under it: half its width, and how far it reaches above and below its centre. */
const PIN = { halfW: 9.5, up: 6.2, down: 13.5 }

/**
 * Where everyone stands on the map: each at their bearing and distance from you (on a square-root scale, since most people are close),
 * then eased apart until no two pins, with their names, touch each other or you. The more people there are, the taller the map grows, so
 * a crowd spreads out instead of piling up. Worked out in the field's own units (100 wide), and the same people always land in the same places.
 */
export function mapLayout(people: Person[], radius: Radius): { spots: Map<string, { x: number; y: number }>; height: number } {
  let result = { spots: new Map<string, { x: number; y: number }>(), height: VIEW_H }
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = 1 + attempt * 0.2
    const height = Math.round(VIEW_H * scale)
    const cy = height * (CENTRE.y / VIEW_H)
    const items = people.map((p, i) => {
      const r = Math.sqrt(Math.min(p.km / radius, 1.04)) * REACH
      const a = (p.bearing * Math.PI) / 180
      const x = CENTRE.x + Math.sin(a) * r * 100
      const y = cy - Math.cos(a) * r * 100 * scale
      return { id: p.id, x, y, ox: x, oy: y, side: i % 2 ? 1 : -1 }
    })
    const clash = () => {
      let any = false
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i]
          const b = items[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const ox = 2 * PIN.halfW + 1 - Math.abs(dx)
          const oy = PIN.up + PIN.down + 1 - Math.abs(dy)
          if (ox > 0 && oy > 0) {
            any = true
            // Push apart along whichever way takes the least.
            if (ox < oy) {
              const s = dx === 0 ? a.side : Math.sign(dx)
              a.x -= (s * ox) / 2
              b.x += (s * ox) / 2
            } else {
              const s = dy === 0 ? a.side : Math.sign(dy)
              a.y -= (s * oy) / 2
              b.y += (s * oy) / 2
            }
          }
        }
        // You, in the middle: nobody sits on top of you.
        const a = items[i]
        const d = Math.hypot(a.x - CENTRE.x, a.y - cy)
        const need = 15
        if (d < need) {
          const ux = d === 0 ? a.side : (a.x - CENTRE.x) / d
          const uy = d === 0 ? 0 : (a.y - cy) / d
          a.x += ux * (need - d)
          a.y += uy * (need - d)
          any = true
        }
      }
      return any
    }
    for (let it = 0; it < 160; it++) {
      const touching = clash()
      for (const a of items) {
        // A light pull back toward where they really are, so the spread stays honest.
        a.x += (a.ox - a.x) * 0.015
        a.y += (a.oy - a.y) * 0.015
        a.x = Math.min(100 - PIN.halfW, Math.max(PIN.halfW, a.x))
        a.y = Math.min(height - PIN.down - 1, Math.max(PIN.up + 1, a.y))
      }
      if (!touching && it > 6) break
    }
    result = { spots: new Map(items.map((a) => [a.id, { x: a.x, y: a.y }])), height }
    if (!clash()) return result
    // Still some touching: give each person the nearest free place on a grid sized to a pin, which cannot overlap. Closer people choose first.
    const gridded = gridPlace(items, height, cy)
    if (gridded) return { spots: gridded, height }
  }
  return result
}

/** A grid of places, each the size of a pin and its name, with none near you; each person takes the free one nearest where they belong. */
function gridPlace(items: { id: string; ox: number; oy: number }[], height: number, cy: number): Map<string, { x: number; y: number }> | null {
  const cols = Math.max(1, Math.floor(100 / (2 * PIN.halfW + 1)))
  const cellW = 100 / cols
  const rowH = PIN.up + PIN.down + 1.5
  const rows = Math.floor((height - 2) / rowH)
  const cells: { x: number; y: number; used: boolean }[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = cellW * (c + 0.5)
      const y = 1 + PIN.up + rowH * r
      if (Math.hypot(x - CENTRE.x, y - cy) >= 17) cells.push({ x, y, used: false })
    }
  }
  const out = new Map<string, { x: number; y: number }>()
  const order = [...items].sort((a, b) => Math.hypot(a.ox - CENTRE.x, a.oy - cy) - Math.hypot(b.ox - CENTRE.x, b.oy - cy))
  for (const it of order) {
    let best: (typeof cells)[number] | undefined
    let bestD = Infinity
    for (const c of cells) {
      if (c.used) continue
      const d = Math.hypot(c.x - it.ox, c.y - it.oy)
      if (d < bestD) {
        bestD = d
        best = c
      }
    }
    if (!best) return null
    best.used = true
    out.set(it.id, { x: best.x, y: best.y })
  }
  return out
}

interface Spot {
  x: number
  y: number
  r: number
}

/**
 * Lays the people out like pebbles in a pool: the best match in the middle, the next ones spiralling out until each finds a place that
 * touches no one else, including their name labels and selection halos.
 */
function pack(people: Person[]) {
  const placed: { left: number; right: number; top: number; bottom: number }[] = []
  const out = new Map<string, Spot>()
  let height = VIEW_H
  const GAP = 2
  const LABEL = 8
  for (const p of [...people].sort((a, b) => b.fit - a.fit)) {
    const r = radiusOf(p)
    const halfWidth = Math.max(r * 1.04 + 1, 11)
    const bounds = (x: number, y: number) => ({
      left: x - halfWidth, right: x + halfWidth,
      top: y - r * 1.04 - 1, bottom: y + r * 1.04 + LABEL,
    })
    let spot: Spot | undefined
    for (let k = 0; k < 3000; k++) {
      const angle = k * 2.399963
      const dist = 1.1 * Math.sqrt(k) * 1.6
      const x = 50 + Math.cos(angle) * dist
      const y = VIEW_H / 2 - 4 + Math.sin(angle) * dist
      const box = bounds(x, y)
      if (box.left < 1 || box.right > 99 || box.top < 1 || box.bottom > height - 1) continue
      if (placed.every((o) => box.right + GAP <= o.left || box.left >= o.right + GAP || box.bottom + GAP <= o.top || box.top >= o.bottom + GAP)) {
        spot = { x, y, r }
        break
      }
    }
    // A denser result set grows the field instead of stacking people at its centre.
    if (!spot) {
      spot = { x: 50, y: height + r * 1.04 + GAP, r }
      height = Math.ceil(bounds(spot.x, spot.y).bottom + GAP)
    }
    placed.push(bounds(spot.x, spot.y))
    out.set(p.id, spot)
  }
  return { spots: out, height }
}

const VIEWS: { id: 'gather' | 'map' | 'places'; label: string; icon: LucideIcon }[] = [
  // Gather is hidden for now. To bring it back, uncomment this line and the Users import above.
  // { id: 'gather', label: 'Gather', icon: Users },
  { id: 'map', label: 'Map', icon: Radar },
  // Streets moved to its own Map tab in the bottom bar. To show it here again, uncomment this line and the MapIcon import.
  // { id: 'places', label: 'Streets', icon: MapIcon },
]

const StreetMap = lazy(() => import('./StreetMap').then((m) => ({ default: m.StreetMap })))

/**
 * Gather keeps the portraits readable while a selected person's details sit directly below.
 * Map is an illustrative sample-data view, not a live location feed.
 */
export function PeopleField({ people }: { people: Person[] }) {
  const { radius, setRadius, focus, setFocus, openSheet } = useConnect()
  const calm = useReducedMotion()
  const [view, setView] = useState<'gather' | 'map' | 'places'>('map')
  const mapped = view === 'map'
  const places = view === 'places'
  const inReach = useMemo(() => people.filter((p) => p.km <= radius), [people, radius])
  const { spots, height } = useMemo(() => pack(inReach), [inReach])
  const map = useMemo(() => mapLayout(inReach, radius), [inReach, radius])
  const fieldHeight = mapped ? map.height : height
  const picked = inReach.find((p) => p.id === focus) ?? null
  const out = inReach.filter((p) => p.out).length
  const spring = calm ? { duration: 0 } : { type: 'spring' as const, stiffness: 170, damping: 22, mass: 0.9 }

  return (
    <section aria-label="People near you" className="text-text-primary">
      <div className="flex flex-col gap-2">
        <h2 className="text-title-1-semibold">
          <span className="tabular-nums">{inReach.length}</span> {inReach.length === 1 ? 'person' : 'people'} close by
        </h2>
        <div className="flex items-center justify-between gap-3">
          <Tabs<`${Radius}`>
            className="ai-scope"
            variant="segment"
            sound={sounds.enabled()}
            value={`${radius}`}
            onValueChange={(v) => {
              haptics.select()
              setRadius(v === '1' ? 1 : v === '3' ? 3 : 5)
            }}
          >
            <TabsList aria-label="How far to look" className="bg-background-primary-default">
              {RADII.map((r) => (
                <TabsTrigger key={r} value={`${r}`} className="min-h-10 px-3 text-body-2-medium">
                  {r} km
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <p className="flex items-center gap-2 text-body-2-medium text-text-secondary" role="status">
            {out > 0 && <span className="size-2 rounded-full bg-accent-500" aria-hidden="true" />}
            {out > 0 ? `${out} out right now` : 'None out right now'}
          </p>
        </div>
      </div>

      {places ? (
        <div className="mt-2">
          <Suspense fallback={<div className="h-[26rem] rounded-3xl bg-background-secondary-default" />}>
            <StreetMap people={inReach} radius={radius} focus={focus} onPick={setFocus} />
          </Suspense>
        </div>
      ) : (
      <div className="relative mx-auto mt-2 w-full max-w-96" style={{ aspectRatio: `100 / ${fieldHeight}` }}>
        {/* The same streets under both views, drawn in and rippled by a drop: in ink on the map, in the accent colour when gathered. */}
        <AnimatePresence>
          {mapped ? (
            <RippleLayer key={`map-${fieldHeight}`} streets={STREETS} blocks={BLOCKS} color="var(--ink)" calm={!!calm} />
          ) : (
            <RippleLayer key={`pool-${fieldHeight}`} streets={STREETS} blocks={BLOCKS} color="var(--c-accent)" calm={!!calm} delay={0.25} />
          )}
        </AnimatePresence>

        {/* You, dropping onto the centre like the pin of the map it came from. */}
        <AnimatePresence>
          {mapped && (
            <motion.span
              key="you"
              className="absolute z-10 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-accent-500 bg-background-primary-default text-caption-1-semibold text-text-primary"
              style={{ left: `${CENTRE.x}%`, top: `${((map.height * (CENTRE.y / VIEW_H)) / map.height) * 100}%` }}
              initial={calm ? false : { scale: 0, y: -24, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0, opacity: 0, transition: { duration: calm ? 0 : 0.2 } }}
              transition={calm ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 20, delay: 0.3 }}
            >
              You
            </motion.span>
          )}
        </AnimatePresence>

        {people.map((p) => {
          const spot = spots.get(p.id)
          const here = !!spot
          const pin = map.spots.get(p.id) ?? { x: 50, y: map.height / 2 }
          const on = picked?.id === p.id
          const dim = picked && !on
          const r = mapped ? 5.6 : spot?.r ?? radiusOf(p)
          const at = mapped ? { x: pin.x, y: (pin.y / map.height) * 100 } : { x: spot?.x ?? 50, y: ((spot?.y ?? 52) / height) * 100 }
          return (
            <motion.button
              key={p.id}
              type="button"
              aria-label={`${p.name}, ${p.km} km away, ${p.fit}% match`}
              aria-pressed={on}
              aria-hidden={!here}
              aria-controls="nearby-person-details"
              data-selected={on}
              tabIndex={here ? 0 : -1}
              onClick={() => {
                haptics.tap()
                setFocus(on ? null : p.id)
              }}
              className="absolute min-h-11 min-w-11 -translate-x-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              style={{ pointerEvents: here ? 'auto' : 'none', translateY: '-50%', zIndex: on ? 20 : 15 }}
              initial={calm ? false : { width: `${r * 2}%`, left: '50%', top: '48%', scale: 0, opacity: 0 }}
              animate={{
                width: `${r * 2}%`,
                left: `${at.x}%`,
                top: `${at.y}%`,
                scale: here ? (on ? 1.04 : 1) : 0,
                opacity: here ? (dim ? 0.85 : 1) : 0,
              }}
              transition={{ ...spring, delay: calm ? 0 : here ? 0.03 * (inReach.findIndex((x) => x.id === p.id) + 1) : 0 }}
              whileTap={calm ? undefined : { scale: 0.94 }}
            >
              <span
                className="block aspect-square w-full rounded-full border-2 border-background-primary-default shadow-sm"
              >
                <PersonAvatar person={p} size="fill" ring={on} />
              </span>
              <span className="pointer-events-none absolute left-1/2 top-full mt-1 flex -translate-x-1/2 flex-col items-center whitespace-nowrap rounded-xl bg-background-secondary-default px-2 py-0.5 text-caption-1-semibold text-text-primary">
                {p.name.split(' ')[0]}
                {mapped && <span className="text-caption-2-regular tabular-nums text-text-secondary">{p.km} km</span>}
              </span>
            </motion.button>
          )
        })}
        {inReach.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-3xl bg-background-secondary-default p-6 text-center">
            <p className="text-title-3-semibold">A little quiet here</p>
            <p className="text-body-regular text-text-secondary">Nobody within {radius} km for this activity. Try a wider distance or another activity.</p>
            {radius < 5 && (
              <Button variant="outline" className="ai-scope min-h-11" onClick={() => { haptics.select(); setRadius(5) }}>
                Look within 5 km
              </Button>
            )}
          </div>
        )}
      </div>
      )}
      <div className="mt-3 flex flex-col items-center gap-2">
        {VIEWS.length > 1 && (
        <div role="tablist" aria-label="People view" className="flex h-10 items-center gap-1">
          {VIEWS.map((v) => {
            const on = view === v.id
            const Icon = v.icon
            return (
              <Fragment key={v.id}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-label={v.label}
                  title={v.label}
                  onClick={() => {
                    haptics.select()
                    setView(v.id)
                  }}
                  className={`flex size-10 cursor-pointer items-center justify-center rounded-full outline-none transition-[background-color,color] duration-200 focus-visible:ring-2 active:scale-95 motion-reduce:transition-none ${
                    on ? 'bg-[var(--ink)] text-[var(--bg)]' : 'text-[var(--ink)]/70 hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon className="size-[18px]" aria-hidden="true" />
                </button>
              </Fragment>
            )
          })}
        </div>
        )}
        <p className="text-center text-caption-1-regular text-text-secondary">
          {places ? 'Sample locations on a street map. Two fingers move it.' : mapped ? 'Sample locations, not live positions. Distances are illustrative.' : 'Tap a person to find your common ground. Bigger portraits, stronger matches.'}
        </p>
      </div>

      <div id="nearby-person-details" className="mt-4" aria-live="polite" aria-atomic="true">
        <AnimatePresence mode="wait" initial={false}>
          {picked ? (
            <motion.div
              key={picked.id}
              className="glass-card rounded-3xl p-4"
              initial={calm ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={calm ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: calm ? 0 : 0.22, ease: [0.2, 0.7, 0.2, 1] }}
            >
              <div className="flex items-center gap-3">
                <PersonAvatar person={picked} size={52} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-title-3-semibold">{picked.name}</h3>
                  <p className="mt-0.5 flex items-center gap-1.5 text-body-2-regular text-text-secondary">
                    <span className={`size-1.5 shrink-0 rounded-full ${picked.out ? 'bg-[var(--c-live)]' : 'bg-text-secondary/40'}`} aria-hidden="true" />
                    <span className="truncate">{picked.km} km away · {picked.out ? 'Out now' : 'Usually out later'}</span>
                  </p>
                </div>
                <span className="flex shrink-0 flex-col items-center rounded-2xl bg-accent-500/10 px-3 py-1 leading-tight text-accent-500">
                  <span className="text-title-3-semibold tabular-nums">{picked.fit}%</span>
                  <span className="text-caption-2-regular">match</span>
                </span>
              </div>
              <p className="mt-3 rounded-2xl bg-[var(--cg-inset)] px-3.5 py-2.5 text-body-medium leading-snug shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.05)]">{picked.match}</p>
              <p className="mt-2.5 flex items-center gap-1.5 text-body-2-regular text-text-secondary">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{picked.status.replace(/^Out now · /, '')}</span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {picked.interests.map((i) => (
                  <InterestTag key={i} id={i} />
                ))}
              </div>
              <div className="mt-4 flex items-center gap-2">
                <WaveButton id={picked.id} name={picked.name} className="min-h-11 flex-1 justify-center px-4" />
                <Button variant="outline" className="ai-scope min-h-11 flex-1" onClick={() => openSheet('person', picked.id)} aria-label={`View ${picked.name}'s profile`}>
                  View profile
                </Button>
              </div>
            </motion.div>
          ) : (
            inReach.length > 0 && (
              <motion.p key="none" className="glass-card rounded-3xl p-6 text-center text-body-regular text-text-secondary" initial={calm ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={calm ? undefined : { opacity: 0 }}>
                Pick a person above to see what you share and send a wave.
              </motion.p>
            )
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}

type Pt = [number, number]
/** The streets, as three points each (start, a bend, end) in fractions of the width and height, running past both edges of the screen. */
type Street = { p: [Pt, Pt, Pt]; w: number; o: number; at: number }
const STREETS: Street[] = [
  { p: [[-0.05, 0.37], [0.5, 0.33], [1.05, 0.35]], w: 1.8, o: 0.2, at: 0.1 },
  { p: [[-0.05, 0.68], [0.5, 0.72], [1.05, 0.67]], w: 1.8, o: 0.2, at: 0.2 },
  { p: [[0.3, -0.05], [0.34, 0.5], [0.3, 1.05]], w: 1.4, o: 0.17, at: 0.3 },
  { p: [[0.7, -0.05], [0.66, 0.5], [0.72, 1.05]], w: 1.4, o: 0.17, at: 0.4 },
  { p: [[-0.05, 0.16], [0.4, 0.26], [1.05, 0.14]], w: 1, o: 0.12, at: 0.5 },
  { p: [[-0.05, 0.9], [0.55, 0.84], [1.05, 0.92]], w: 1, o: 0.12, at: 0.58 },
  { p: [[0.12, -0.05], [0.1, 0.5], [0.14, 1.05]], w: 0.9, o: 0.1, at: 0.66 },
  { p: [[0.5, -0.05], [0.53, 0.5], [0.49, 1.05]], w: 0.9, o: 0.1, at: 0.72 },
  { p: [[0.88, -0.05], [0.9, 0.5], [0.86, 1.05]], w: 0.9, o: 0.1, at: 0.78 },
  { p: [[-0.05, 0.52], [0.5, 0.5], [1.05, 0.53]], w: 0.9, o: 0.1, at: 0.84 },
]
const BLOCKS = [
  { x: 0.04, y: 0.4, w: 0.13, h: 0.2 },
  { x: 0.37, y: 0.12, w: 0.1, h: 0.15 },
  { x: 0.76, y: 0.74, w: 0.15, h: 0.17 },
  { x: 0.78, y: 0.14, w: 0.11, h: 0.18 },
  { x: 0.4, y: 0.78, w: 0.11, h: 0.12 },
  { x: 0.93, y: 0.4, w: 0.09, h: 0.2 },
]
const SAMPLES = 44
const RIPPLE = { amp: 5, wavelength: 64, speed: 170, life: 1.9, total: 3.8 }

/** A street's points at time `t` (seconds) after a drop at `c`: each point is pushed sideways by a wave that travels out from the drop and dies away. */
function streetPath(street: Street, W: number, H: number, c: Pt | null, t: number): string {
  const [P0, P1, P2] = street.p
  const tx = P2[0] * W - P0[0] * W
  const ty = P2[1] * H - P0[1] * H
  const len = Math.hypot(tx, ty) || 1
  const nx = -ty / len
  const ny = tx / len
  const front = RIPPLE.speed * t
  const fade = c ? Math.exp(-t / RIPPLE.life) : 0
  let d = ''
  for (let i = 0; i <= SAMPLES; i++) {
    const u = i / SAMPLES
    const k = 1 - u
    let x = (k * k * P0[0] + 2 * k * u * P1[0] + u * u * P2[0]) * W
    let y = (k * k * P0[1] + 2 * k * u * P1[1] + u * u * P2[1]) * H
    if (c && fade > 0.01) {
      const dist = Math.hypot(x - c[0], y - c[1])
      const s = dist - front
      const wave = Math.sin((2 * Math.PI * s) / RIPPLE.wavelength) * Math.exp(-((s / (1.5 * RIPPLE.wavelength)) ** 2)) * Math.exp(-dist / (1.3 * W))
      x += nx * RIPPLE.amp * wave * fade
      y += ny * RIPPLE.amp * wave * fade
    }
    d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1)
  }
  return d
}

/**
 * The streets of the map, drawn across the full width of the screen with no frame (they fade out at the top and bottom only). They draw
 * themselves in line by line, then a drop falls in the middle and a ripple runs out through them like water: each line is bent sideways by
 * a wave that travels from the drop and dies away in a few seconds. Touching the empty map drops another one right there. The ripple is
 * worked out for about four seconds after each drop and then everything is still, so nothing runs by itself.
 */
function RippleLayer({ streets, blocks, color, calm, delay = 0.45 }: { streets: Street[]; blocks: typeof BLOCKS; color: string; calm: boolean; delay?: number }) {
  const layer = useRef<HTMLDivElement>(null)
  const paths = useRef<(SVGPathElement | null)[]>([])
  const [size, setSize] = useState({ W: 390, H: 440 })
  const [drop, setDrop] = useState<{ x: number; y: number; n: number } | null>(null)

  useLayoutEffect(() => {
    const measure = () => {
      const el = layer.current
      if (el) setSize({ W: document.documentElement.clientWidth, H: el.offsetHeight })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  // The first drop falls in the middle once the lines have started to draw.
  useEffect(() => {
    const id = window.setTimeout(() => setDrop({ x: size.W / 2, y: size.H * 0.48, n: 0 }), calm ? 0 : delay * 1000)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the map opens
  }, [])

  useEffect(() => {
    const { W, H } = size
    if (calm || !drop) {
      streets.forEach((s, i) => paths.current[i]?.setAttribute('d', streetPath(s, W, H, null, 0)))
      return
    }
    const t0 = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const t = (now - t0) / 1000
      const still = t >= RIPPLE.total
      streets.forEach((s, i) => paths.current[i]?.setAttribute('d', streetPath(s, W, H, still ? null : [drop.x, drop.y], t)))
      if (!still) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [drop, size, calm, streets])

  const touch = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setDrop((d) => ({ x: e.clientX - box.left + (size.W - box.width) / 2, y: e.clientY - box.top, n: (d?.n ?? 0) + 1 }))
  }

  return (
    <motion.div className="absolute inset-0" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: calm ? 0 : 0.35 } }}>
      <svg
        width={size.W}
        height={size.H}
        viewBox={`0 0 ${size.W} ${size.H}`}
        className="pointer-events-none absolute left-1/2 top-0 max-w-none -translate-x-1/2"
        style={{ maskImage: 'linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)' }}
        aria-hidden="true"
      >
        {blocks.map((b, i) => (
          <motion.rect
            key={i}
            x={b.x * size.W}
            y={b.y * size.H}
            width={b.w * size.W}
            height={b.h * size.H}
            rx="6"
            fill="var(--ink)"
            fillOpacity="0.055"
            initial={{ opacity: calm ? 1 : 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: calm ? 0 : 0.5, delay: calm ? 0 : 0.5 + i * 0.07 }}
          />
        ))}
        {streets.map((s, i) => (
          <motion.path
            key={i}
            ref={(el: SVGPathElement | null) => {
              paths.current[i] = el
            }}
            d={streetPath(s, size.W, size.H, null, 0)}
            fill="none"
            stroke={color}
            strokeOpacity={s.o}
            strokeWidth={s.w}
            strokeLinecap="round"
            initial={{ pathLength: calm ? 1 : 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: calm ? 0 : 0.8, delay: calm ? 0 : s.at, ease: 'easeOut' }}
          />
        ))}
      </svg>
      {/* Behind the people: touch the empty map and a drop falls there. */}
      <div ref={layer} className="absolute inset-0" onPointerDown={touch} />
    </motion.div>
  )
}
