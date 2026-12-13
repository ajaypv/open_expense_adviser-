import { motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { Map as MapLibreMap, Marker } from 'maplibre-gl'
// MapLibre runs its drawing in a worker; Vite needs to be told where that file is.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { interestOf, photoOf, type Person } from './data'
import { CollapseIcon, ExpandIcon, GlassRim, GlassSweep, InfoIcon, ClusterPin, MapButton, PinCallout, PlacePin, ZoomPill, glass } from './mapParts'
import { useProximity } from './proximity'
import { LocateFixed } from 'lucide-react'
import type { Route } from './routes'
import { MOCK_PLACE } from './skyOfDay'
import { streetStyle } from './streetStyle'

/** The mock "you": Bandra West, Mumbai. People are placed from their distance and direction, so this is a sample, not a live location feed. */
export const HOME: [number, number] = [MOCK_PLACE.lon, MOCK_PLACE.lat]

/** The point `km` away from `from` in the direction `bearing` (degrees clockwise from north). Flat-earth is exact enough at a few km. */
export function offset(from: [number, number], km: number, bearing: number): [number, number] {
  const r = (bearing * Math.PI) / 180
  const dLat = (km * Math.cos(r)) / 110.574
  const dLon = (km * Math.sin(r)) / (111.32 * Math.cos((from[1] * Math.PI) / 180))
  return [from[0] + dLon, from[1] + dLat]
}

/** The glass reveal and the pins fading in one by one happen the first time this view is opened, never again. */
const SEEN = 'connect.streets.intro'
const PLACES_AT = 0.66 * 2100
const seenBefore = () => {
  try {
    return localStorage.getItem(SEEN) === '1'
  } catch {
    return true
  }
}

const isDark = () => document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches)

/**
 * The people near you on a real street map (MapLibre GL, vector tiles), dressed like the Places Map component: glass pins that open into photo
 * cards, glass controls (expand, zoom) and a map-credits button that stays folded until it is tapped. It is loaded only when this view is picked.
 * One finger scrolls the page and two move the map, so the map never traps a scroll.
 */
export function StreetMap({ people, radius, focus, onPick, page = false, routes = [], home = HOME }: { people: Person[]; radius: number; focus: string | null; onPick: (id: string | null) => void; page?: boolean; routes?: Route[]; home?: [number, number] }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibreMap | null>(null)
  const lib = useRef<typeof import('maplibre-gl') | null>(null)
  const pins = useRef<{ marker: Marker; root: Root | null }[]>([])
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [credits, setCredits] = useState(false)
  // The photo rail steps back while the map is being dragged or zoomed, so it never hides what you are looking at.
  const [moving, setMoving] = useState(false)
  const [refit, setRefit] = useState(0)
  // Bumped when the zoom settles, so the pins are grouped again for the new scale.
  const [zoomTick, setZoomTick] = useState(0)
  const dark = isDark()
  const calm = useReducedMotion()
  // Decided once, when the view first appears: is this the first time it has ever been opened?
  const rail = useProximity({ radius: 100, smoothing: 100, calm: !!calm })
  const [intro] = useState(() => !seenBefore() && !calm)
  const [sweeping, setSweeping] = useState(intro)
  const firstBuild = useRef(intro)
  const done = useCallback(() => setSweeping(false), [])

  useEffect(() => {
    if (!ready || !intro) return
    try {
      localStorage.setItem(SEEN, '1')
    } catch {
      /* private mode: it just plays again next time */
    }
  }, [ready, intro])

  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        const [ml] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')])
        if (gone || !box.current) return
        lib.current = ml
        ml.setWorkerUrl(workerUrl)
        const m = new ml.Map({
          container: box.current,
          style: streetStyle(isDark()),
          center: home,
          zoom: 13,
          minZoom: 11,
          maxZoom: 18,
          attributionControl: false,
          cooperativeGestures: false,
          pitchWithRotate: false,
          dragRotate: false,
          fadeDuration: 120,
        })
        map.current = m
        // An error before the first draw means the style could not be fetched (offline): say so instead of a blank box.
        let drawn = false
        let calmTimer: ReturnType<typeof setTimeout> | undefined
        const stir = (e: { originalEvent?: unknown }) => {
          if (!e.originalEvent) return
          clearTimeout(calmTimer)
          setMoving(true)
        }
        m.on('zoomend', () => setZoomTick((n) => n + 1))
        m.on('dragstart', stir)
        m.on('zoomstart', stir)
        m.on('moveend', (e) => {
          if (!(e as { originalEvent?: unknown }).originalEvent) return
          calmTimer = setTimeout(() => setMoving(false), 700)
        })
        m.once('load', () => {
          drawn = true
          if (!gone) setReady(true)
        })
        m.on('error', () => {
          if (!drawn && !gone) setFailed(true)
        })
      } catch {
        if (!gone) setFailed(true)
      }
    })()
    return () => {
      gone = true
      for (const p of pins.current) {
        p.marker.remove()
        const root = p.root
        if (root) setTimeout(() => root.unmount())
      }
      pins.current = []
      map.current?.remove()
      map.current = null
    }
  }, [])

  // Pins and the view, redrawn whenever the people, the distance or the picked person change.
  useEffect(() => {
    const m = map.current
    const ml = lib.current
    if (!ready || !m || !ml) return
    for (const p of pins.current) {
      p.marker.remove()
      const root = p.root
      if (root) setTimeout(() => root.unmount())
    }
    pins.current = []

    const me = document.createElement('div')
    me.className = 'size-4 rounded-full border-[3px] border-white bg-[#3b86e8] shadow-[0_0_0_6px_rgba(59,134,232,0.25)]'
    me.setAttribute('aria-label', 'You')
    pins.current.push({ marker: new ml.Marker({ element: me, anchor: 'center' }).setLngLat(home).addTo(m), root: null })

    const animate = firstBuild.current
    firstBuild.current = false

    // Pins closer than this many pixels on the screen are gathered into one numbered bubble. The picked person is never gathered.
    const GATHER = 46
    const spot = people.map((p) => ({ p, ll: offset(home, p.km, p.bearing), pt: m.project(offset(home, p.km, p.bearing)) }))
    const used = new Set<string>()
    const groups: (typeof spot)[] = []
    for (const a of spot) {
      if (used.has(a.p.id)) continue
      used.add(a.p.id)
      const g = [a]
      if (a.p.id !== focus) {
        for (const b of spot) {
          if (used.has(b.p.id) || b.p.id === focus) continue
          if (Math.hypot(a.pt.x - b.pt.x, a.pt.y - b.pt.y) < GATHER) {
            used.add(b.p.id)
            g.push(b)
          }
        }
      }
      groups.push(g)
    }

    groups.forEach((g, i) => {
      const el = document.createElement('div')
      const inner = document.createElement('div')
      el.appendChild(inner)
      const root = createRoot(inner)
      let at: [number, number]
      if (g.length > 1) {
        at = [g.reduce((n, x) => n + x.ll[0], 0) / g.length, g.reduce((n, x) => n + x.ll[1], 0) / g.length]
        root.render(
          <ClusterPin
            count={g.length}
            dark={dark}
            onPress={() => {
              const bb = new ml.LngLatBounds(g[0].ll, g[0].ll)
              g.forEach((x) => bb.extend(x.ll))
              m.fitBounds(bb, { padding: { top: 140, bottom: 220, left: 60, right: 110 }, maxZoom: 15, duration: calm ? 0 : 500 })
            }}
          />,
        )
      } else {
        const p = g[0].p
        at = g[0].ll
        const on = p.id === focus
        root.render(on ? <PinCallout person={p} dark={dark} onPress={() => onPick(null)} /> : <PlacePin person={p} dark={dark} onPress={() => onPick(p.id)} />)
      }
      const marker = new ml.Marker({ element: el, anchor: 'bottom' }).setLngLat(at).addTo(m)
      if (g.length === 1 && g[0].p.id === focus) marker.getElement().style.zIndex = '3'
      pins.current.push({ marker, root })
      // First open only: each pin comes in sharp out of a blur, after the glass wave has passed.
      if (animate) {
        inner.animate(
          [{ opacity: 0, transform: 'scale(0.9)', filter: 'blur(8px)' }, { opacity: 1, transform: 'scale(1)', filter: 'blur(0px)' }],
          { duration: 500, delay: PLACES_AT + i * 60, easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)', fill: 'backwards' },
        )
      }
    })
  }, [ready, people, focus, onPick, dark, zoomTick, calm, home[0], home[1]])

  // A dashed route from you to the person picked, drawn under the pins.
  useEffect(() => {
    const m = map.current
    if (!ready || !m) return
    const p = people.find((x) => x.id === focus)
    const data = { type: 'FeatureCollection' as const, features: p ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: [home, offset(home, p.km, p.bearing)] } }] : [] }
    const src = m.getSource('me-route') as { setData: (d: unknown) => void } | undefined
    if (src) {
      src.setData(data)
      return
    }
    m.addSource('me-route', { type: 'geojson', data })
    m.addLayer({ id: 'me-route-casing', type: 'line', source: 'me-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark ? '#1c1c1f' : '#ffffff', 'line-width': 7, 'line-opacity': 0.9 } })
    m.addLayer({ id: 'me-route', type: 'line', source: 'me-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark ? '#3392ff' : '#1f7aff', 'line-width': 3.5, 'line-dasharray': [1.2, 1.6] } })
  }, [ready, people, focus, dark, home[0], home[1]])

  // Walking and running routes, when the Routes chip is on: each drawn in its activity's colour under the pins.
  useEffect(() => {
    const m = map.current
    if (!ready || !m) return
    const data = { type: 'FeatureCollection' as const, features: routes.map((r) => ({ type: 'Feature' as const, properties: { color: interestOf(r.kind).color }, geometry: { type: 'LineString' as const, coordinates: r.line } })) }
    const src = m.getSource('map-routes') as unknown as { setData: (d: unknown) => void } | undefined
    if (src) {
      src.setData(data)
      return
    }
    m.addSource('map-routes', { type: 'geojson', data })
    const round = { 'line-cap': 'round', 'line-join': 'round' } as const
    m.addLayer({ id: 'map-routes-casing', type: 'line', source: 'map-routes', layout: round, paint: { 'line-color': dark ? '#1c1c1f' : '#ffffff', 'line-width': 8, 'line-opacity': 0.9 } })
    m.addLayer({ id: 'map-routes', type: 'line', source: 'map-routes', layout: round, paint: { 'line-color': ['get', 'color'], 'line-width': 4.5 } })
  }, [ready, routes, dark])

  // The whole group in view whenever the people, the distance or the size change.
  useEffect(() => {
    const m = map.current
    const ml = lib.current
    if (!ready || !m || !ml) return
    const bounds = new ml.LngLatBounds(offset(home, radius, 225), offset(home, radius, 45))
    for (const p of people) bounds.extend(offset(home, p.km, p.bearing))
    m.resize()
    m.fitBounds(bounds, { padding: page ? { top: 130, bottom: 190, left: 30, right: 100 } : { top: 70, bottom: 40, left: 40, right: 100 }, maxZoom: 16, duration: 0 })
  }, [ready, people, radius, expanded, page, refit, home[0], home[1]])

  // A picked person glides into the clear part of the map, below the controls and above the cards, so the card that opens is never cut off.
  useEffect(() => {
    const m = map.current
    const p = people.find((x) => x.id === focus)
    if (!ready || !m || !p) return
    // Shifted with an offset, not with padding: MapLibre keeps padding, and a kept padding leaves later zooms no room to fit anything.
    const pad = page ? { top: 290, bottom: 200, left: 20, right: 94 } : { top: 190, bottom: 20, left: 20, right: 94 }
    m.easeTo({
      center: offset(home, p.km, p.bearing),
      offset: [(pad.left - pad.right) / 2, (pad.top - pad.bottom) / 2],
      duration: calm ? 0 : 450,
    })
  }, [ready, focus, people, calm, page, home[0], home[1]])

  // The rail leans toward its middle (or the finger) from the start, and keeps the picked person leaning in.
  const { aim: aimRail, setActive: setRailActive } = rail
  useEffect(() => {
    if (ready) aimRail()
  }, [ready, people, aimRail])
  useEffect(() => {
    setRailActive(people.findIndex((p) => p.id === focus) >= 0 ? people.findIndex((p) => p.id === focus) : null)
  }, [focus, people, setRailActive])

  // The map takes the whole screen when expanded, and gives it back (and the page its scroll) when collapsed.
  useEffect(() => {
    const id = requestAnimationFrame(() => map.current?.resize())
    if (!expanded) return () => cancelAnimationFrame(id)
    const keep = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      cancelAnimationFrame(id)
      document.body.style.overflow = keep
    }
  }, [expanded])

  return (
    <div
      className={
        page
          ? 'absolute inset-0 overflow-hidden bg-background-secondary-default'
          : expanded
          ? 'fixed inset-0 z-[80] overflow-hidden bg-background-secondary-default'
          : 'relative -mx-5 h-[26rem] overflow-hidden rounded-[1.75rem] shadow-[0_16px_34px_-14px_rgba(40,60,120,0.45)]'
      }
    >
      <div className="absolute inset-0">
        <div ref={box} className="size-full" />
        {sweeping && ready && <GlassSweep dark={dark} onDone={done} />}
      </div>

      {/* The people as photos only: a slim rail down the right side. Items lean toward the middle of the rail (or the mouse) as it scrolls, after the Line Sidebar. */}
      {ready && people.length > 0 && (
        <div
          data-map-column
          ref={(n) => {
            rail.list.current = n
          }}
          onScroll={rail.aim}
          onPointerMove={rail.onPointerMove}
          onPointerLeave={rail.onPointerLeave}
          aria-label="People on the map"
          className={`line-rail absolute right-2 z-[3] w-[84px] touch-pan-y transition-opacity duration-300 ${moving ? 'pointer-events-none opacity-25' : ''} overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${page ? 'bottom-28 top-[calc(env(safe-area-inset-top)+4.25rem)]' : 'bottom-3 top-3'}`}
        >
          <ul className="line-rail__list py-[40%]">
            {people.map((p, i) => (
              <motion.li
                key={p.id}
                ref={(node) => {
                  rail.item(i)(node)
                  if (node && p.id === focus) node.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
                }}
                className="line-rail__item"
                initial={intro ? { opacity: 0, scale: 0.9 } : false}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1], delay: intro ? PLACES_AT / 1000 + i * 0.06 : 0 }}
              >
                <span aria-hidden="true" className="line-rail__marker" />
                <button
                  type="button"
                  onClick={() => onPick(p.id === focus ? null : p.id)}
                  aria-label={`${p.name}, ${p.km} km away, ${p.fit}% match`}
                  aria-pressed={p.id === focus}
                  className="line-rail__label outline-none focus-visible:ring-2"
                >
                  <span
                    className={`line-rail__ring block size-[60px] overflow-hidden rounded-2xl p-0.5 backdrop-blur-[6px] ${
                      dark ? 'bg-[#171717]/80 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.1)]' : 'bg-white/80 shadow-[inset_0_0_0_0.5px_#fff]'
                    }`}
                  >
                    <span className="block size-full overflow-hidden rounded-[14px]" style={{ background: interestOf(p.interests[0]).color }}>
                      <img src={photoOf(p.id)} alt="" draggable={false} className="size-full object-cover object-center" onError={(e) => (e.currentTarget.style.display = 'none')} />
                    </span>
                  </span>
                  <span className="line-rail__name max-w-full truncate rounded-full bg-[var(--glass-strong-bg)] px-1.5 text-[0.6875rem] font-semibold leading-4">{p.name.split(' ')[0]}</span>
                </button>
              </motion.li>
            ))}
          </ul>
        </div>
      )}

      {!expanded && !page && <GlassRim dark={dark} radius={28} />}

      <div className="absolute left-3 top-3 z-[4] flex items-center gap-2" style={page ? { top: 'calc(env(safe-area-inset-top) + 4.25rem)', left: '1rem' } : expanded ? { top: 'max(1.125rem, env(safe-area-inset-top))', left: 'max(1.125rem, env(safe-area-inset-left))' } : undefined}>
        {!page && (
          <MapButton label={expanded ? 'Collapse map' : 'Expand map'} dark={dark} onClick={() => setExpanded((v) => !v)}>
            {expanded ? <CollapseIcon className="size-[18px]" /> : <ExpandIcon className="size-[18px]" />}
          </MapButton>
        )}
        <ZoomPill dark={dark} onIn={() => map.current?.zoomIn()} onOut={() => map.current?.zoomOut()} />
        <MapButton label="Back to me" dark={dark} onClick={() => setRefit((n) => n + 1)}>
          <LocateFixed size={18} aria-hidden="true" />
        </MapButton>
      </div>

      {/* The credits stay folded to a small info button until it is tapped, as in the reference. */}
      <div className={`absolute left-3 ${page ? 'bottom-[calc(4.35rem+env(safe-area-inset-bottom))] z-[8] flex flex-col-reverse items-start gap-1' : 'bottom-3 z-[4] flex items-center gap-1'}`}>
        <button
          type="button"
          aria-label="Map credits"
          aria-expanded={credits}
          onClick={() => setCredits((v) => !v)}
          onPointerDown={(e) => e.stopPropagation()}
          className={`flex size-5 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 ${glass(dark)} opacity-90`}
        >
          <InfoIcon className="size-3.5 opacity-70" />
        </button>
        {credits && (
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[0.6875rem] font-medium ${glass(dark)}`}
          >
            © OpenStreetMap contributors, OpenMapTiles, OpenFreeMap
          </a>
        )}
      </div>

      {!ready && !failed && <p className="absolute inset-0 flex items-center justify-center text-body-2-medium text-text-secondary">Loading the map…</p>}
      {failed && !ready && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-body-2-medium text-text-secondary">The map needs a connection. Gather and Map still work offline.</p>}
    </div>
  )
}
