import { LocateFixed } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { Map as MapLibreMap, Marker } from 'maplibre-gl'
// MapLibre runs its drawing in a worker; Vite needs to be told where that file is.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { ClusterPin, GlassRim, InfoIcon, MapButton, PinShape, ZoomPill, glass } from '../connect/mapParts'
import { streetStyle } from '../connect/streetStyle'
import { formatMoney } from '../db/money'
import type { Spot } from '../insights/places'
import { categoryIcon } from './categoryIcon'
import { Icon } from './Icon'

const isDark = () => document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches)
const timesOf = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`

/**
 * The pin for a place you spent at: the glass bubble of the Connect map, with the icon of what you mostly spent on there and what it all came
 * to. It grows to fit the amount.
 */
function SpotPin({ spot, currency, dark, onPress, open }: { spot: Spot; currency: string; dark: boolean; onPress: () => void; open?: boolean }) {
  const price = formatMoney(spot.totalMinor, currency)
  return (
    <PinShape
      dark={dark}
      onPress={onPress}
      width={Math.max(58, 34 + price.length * 7.4)}
      label={`${spot.name}, ${price}, ${timesOf(spot.count)}${open ? '. See the entries in Activity' : ''}`}
    >
      <span className="absolute inset-x-0 top-[5px] flex items-center justify-center gap-1 whitespace-nowrap" style={{ color: dark ? '#fff' : '#171717' }}>
        <span style={{ color: spot.color }}>
          <Icon name={categoryIcon(spot.categoryName)} size={17} weight={2.2} />
        </span>
        <span className="text-[0.8125rem] font-bold tabular-nums">{price}</span>
      </span>
    </PinShape>
  )
}

/** What the map says about the picked place: its name, what was spent there and how often, over its pin. Tap it to put it away. */
function SpotCallout({ spot, currency, dark, onPress }: { spot: Spot; currency: string; dark: boolean; onPress: () => void }) {
  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={onPress}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={`${spot.name}: ${formatMoney(spot.totalMinor, currency)}, ${timesOf(spot.count)}. Tap to close`}
        className={`mb-1.5 block max-w-[12rem] cursor-pointer rounded-2xl px-3 py-2 text-start outline-none backdrop-blur-[6px] focus-visible:ring-2 ${
          dark ? 'bg-[#171717]/80 text-neutral-50 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.1)]' : 'bg-white/85 text-neutral-950 shadow-[inset_0_0_0_0.5px_#fff,0_6px_18px_rgba(40,60,120,0.2)]'
        }`}
      >
        <span className="block truncate text-[0.8125rem] font-semibold leading-tight">{spot.name}</span>
        <span className={`mt-1 block text-xs leading-tight tabular-nums ${dark ? 'text-neutral-300' : 'text-neutral-500'}`}>
          {formatMoney(spot.totalMinor, currency)} · {timesOf(spot.count)}
        </span>
      </button>
      <div className="scale-110 drop-shadow-[0_4px_8px_rgba(59,134,232,0.45)]">
        <SpotPin spot={spot} currency={currency} dark={dark} onPress={onPress} />
      </div>
    </div>
  )
}

/**
 * Where your spending was recorded, on the same street map as Connect: a pin for each place with the icon of what you spent on there, pins that
 * would overlap gathered into a numbered bubble, the picked place called out with what it came to, and glass zoom and fit buttons. It is open as
 * soon as it is shown; its pictures come from OpenFreeMap, which learns roughly which area is being looked at and nothing else.
 */
export function SpendMap({
  spots,
  currency,
  picked,
  onPick,
  onOpen,
  page = false,
  height = 'h-80',
  controls = true,
}: {
  spots: Spot[]
  currency: string
  picked: string | null
  onPick: (key: string | null) => void
  /** When given, a tap on a pin goes here (to the place's entries) instead of picking it. */
  onOpen?: (spot: Spot) => void
  /** Fill the space it is in (the Map tab) instead of being a rounded panel. */
  page?: boolean
  /** The height of the panel when it is not the whole page (a Tailwind class). */
  height?: string
  /** The zoom and fit buttons. Left out for a small, glanceable map. */
  controls?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibreMap | null>(null)
  const lib = useRef<typeof import('maplibre-gl') | null>(null)
  const pins = useRef<{ marker: Marker; root: Root }[]>([])
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [credits, setCredits] = useState(false)
  const [zoomTick, setZoomTick] = useState(0)
  const [refit, setRefit] = useState(0)
  const dark = isDark()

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
          center: [78.9629, 20.5937],
          zoom: 4,
          minZoom: 2,
          maxZoom: 18,
          attributionControl: false,
          cooperativeGestures: false,
          pitchWithRotate: false,
          dragRotate: false,
          fadeDuration: 120,
        })
        map.current = m
        let drawn = false
        m.on('zoomend', () => setZoomTick((n) => n + 1))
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
        setTimeout(() => p.root.unmount())
      }
      pins.current = []
      map.current?.remove()
      map.current = null
    }
  }, [page])

  const fit = useCallback(() => {
    const m = map.current
    const ml = lib.current
    if (!m || !ml || spots.length === 0) return
    m.resize()
    if (spots.length === 1) {
      m.jumpTo({ center: [spots[0].lon, spots[0].lat], zoom: 15 })
      return
    }
    const b = new ml.LngLatBounds([spots[0].lon, spots[0].lat], [spots[0].lon, spots[0].lat])
    spots.forEach((s) => b.extend([s.lon, s.lat]))
    m.fitBounds(b, { padding: page ? { top: 130, bottom: 150, left: 50, right: 50 } : 56, maxZoom: 15, duration: 0 })
  }, [spots, page])

  // The whole set in view when the places change, and again whenever "fit" is tapped.
  useEffect(() => {
    if (ready) fit()
  }, [ready, fit, refit])

  // Pins, with the ones that would overlap gathered into numbered bubbles. The picked place is never gathered.
  useEffect(() => {
    const m = map.current
    const ml = lib.current
    if (!ready || !m || !ml) return
    for (const p of pins.current) {
      p.marker.remove()
      setTimeout(() => p.root.unmount())
    }
    pins.current = []
    const GATHER = 46
    const pts = spots.map((s) => ({ s, pt: m.project([s.lon, s.lat]) }))
    const used = new Set<string>()
    for (const a of pts) {
      if (used.has(a.s.key)) continue
      used.add(a.s.key)
      const g = [a]
      if (a.s.key !== picked) {
        for (const b of pts) {
          if (used.has(b.s.key) || b.s.key === picked) continue
          if (Math.hypot(a.pt.x - b.pt.x, a.pt.y - b.pt.y) < GATHER) {
            used.add(b.s.key)
            g.push(b)
          }
        }
      }
      const el = document.createElement('div')
      const root = createRoot(el)
      let at: [number, number]
      if (g.length > 1) {
        at = [g.reduce((n, x) => n + x.s.lon, 0) / g.length, g.reduce((n, x) => n + x.s.lat, 0) / g.length]
        root.render(
          <ClusterPin
            count={g.length}
            dark={dark}
            onPress={() => {
              const bb = new ml.LngLatBounds([g[0].s.lon, g[0].s.lat], [g[0].s.lon, g[0].s.lat])
              g.forEach((x) => bb.extend([x.s.lon, x.s.lat]))
              m.fitBounds(bb, { padding: page ? { top: 140, bottom: 200, left: 60, right: 60 } : 70, maxZoom: 16, duration: 450 })
            }}
          />,
        )
      } else {
        const s = g[0].s
        at = [s.lon, s.lat]
        root.render(s.key === picked ? <SpotCallout spot={s} currency={currency} dark={dark} onPress={() => onPick(null)} /> : <SpotPin spot={s} currency={currency} dark={dark} open={!!onOpen} onPress={() => (onOpen ? onOpen(s) : onPick(s.key))} />)
      }
      const marker = new ml.Marker({ element: el, anchor: 'bottom' }).setLngLat(at).addTo(m)
      if (g.length === 1 && g[0].s.key === picked) marker.getElement().style.zIndex = '3'
      pins.current.push({ marker, root })
    }
  }, [ready, spots, picked, dark, zoomTick, currency, onPick, onOpen, page])

  // A picked place glides toward the middle, below the buttons and above what sits at the bottom, so its callout is never cut off.
  useEffect(() => {
    const m = map.current
    const s = spots.find((x) => x.key === picked)
    if (!ready || !m || !s) return
    m.easeTo({ center: [s.lon, s.lat], offset: [0, page ? 40 : 70], duration: 450 })
  }, [ready, picked, spots, page])

  return (
    <div className={page ? 'absolute inset-0 overflow-hidden bg-surface-2' : `relative isolate z-0 ${height} overflow-hidden rounded-[1.75rem] bg-surface-2 shadow-[0_14px_30px_-14px_rgba(40,60,120,0.4)]`} role="region" aria-label="Map of where you spent">
      <div className="absolute inset-0">
        <div ref={box} className="size-full" />
      </div>
      {!page && <GlassRim dark={dark} radius={28} />}

      {controls && <div className="absolute left-3 z-[4] flex items-center gap-2" style={{ top: page ? '4.25rem' : '0.75rem' }}>
        <ZoomPill dark={dark} onIn={() => map.current?.zoomIn()} onOut={() => map.current?.zoomOut()} />
        <MapButton label="Show all places" dark={dark} onClick={() => setRefit((n) => n + 1)}>
          <LocateFixed size={18} aria-hidden="true" />
        </MapButton>
      </div>}

      <div className={`absolute left-3 z-[4] flex flex-col-reverse items-start gap-1 ${page ? 'bottom-2' : 'bottom-3'}`}>
        <button
          type="button"
          aria-label="Map credits"
          aria-expanded={credits}
          onClick={() => setCredits((v) => !v)}
          className={`flex size-5 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 ${glass(dark)} opacity-90`}
        >
          <InfoIcon className="size-3.5 opacity-70" />
        </button>
        {credits && (
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[0.6875rem] font-medium ${glass(dark)}`}>
            © OpenStreetMap contributors, OpenMapTiles, OpenFreeMap
          </a>
        )}
      </div>

      {!ready && !failed && <p className="absolute inset-0 flex items-center justify-center text-sm text-ink-2">Loading the map…</p>}
      {failed && !ready && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-ink-2">The map needs an internet connection. The list still works.</p>}
    </div>
  )
}
