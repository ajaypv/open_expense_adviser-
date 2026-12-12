import { useEffect, useMemo, useRef, useState } from 'react'
import type { Map as MapLibreMap, Marker } from 'maplibre-gl'
// MapLibre runs its drawing in a worker; Vite needs to be told where that file is.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { haptics } from '../health/core/haptics'
import { AnimatedKindIcon, KIND_VERB } from './activityIcons'
import { INTERESTS, interestOf, personById, type InterestId } from './data'
import { GlassRim, walkMinutes } from './mapParts'
import { pointAlong, ROUTES, shiftRoutes, type Route } from './routes'
import { homeOf, useLiveState } from './livePlace'
import { MOCK_PLACE } from './skyOfDay'
import { streetStyle } from './streetStyle'
import { PersonAvatar } from './ui'

const isDark = () => document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches)
const FILTERS: { id: InterestId | 'all'; label: string }[] = [{ id: 'all', label: 'All' }, ...INTERESTS.filter((i) => i.id !== 'other').map((i) => ({ id: i.id, label: KIND_VERB[i.id] }))]

const collection = (routes: Route[]) => ({
  type: 'FeatureCollection' as const,
  features: routes.map((r) => ({ type: 'Feature' as const, properties: { id: r.id }, geometry: { type: 'LineString' as const, coordinates: r.line } })),
})

/**
 * Where to go for a walk or a run, after the Departures Board: a filter, a list of places with when they are best and who is out there now, and a
 * map that draws the one you pick (the others stay faint). A route with someone on it shows a dot part-way along. Loaded only when scrolled to.
 */
export function RoutesBoard() {
  const [filter, setFilter] = useState<InterestId | 'all'>('all')
  const [selected, setSelected] = useState<string | null>('carter')
  // The sample routes start from wherever the person really is.
  const [lon, lat] = homeOf(useLiveState())
  const routes = useMemo(() => shiftRoutes(ROUTES, lon - MOCK_PLACE.lon, lat - MOCK_PLACE.lat), [lon, lat])
  const visible = useMemo(() => routes.filter((r) => filter === 'all' || r.kind === filter), [routes, filter])
  const route = visible.find((r) => r.id === selected) ?? null

  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibreMap | null>(null)
  const lib = useRef<typeof import('maplibre-gl') | null>(null)
  const marks = useRef<Marker[]>([])
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const dark = isDark()

  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        const [ml] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')])
        if (gone || !box.current) return
        lib.current = ml
        ml.setWorkerUrl(workerUrl)
        const m = new ml.Map({ container: box.current, style: streetStyle(isDark()), center: [72.826, 19.055], zoom: 12.6, minZoom: 11, maxZoom: 17, attributionControl: { compact: true }, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false, fadeDuration: 120 })
        map.current = m
        let drawn = false
        m.once('load', () => {
          drawn = true
          // The credits start folded to their small info button, as on the other maps.
          m.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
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
      marks.current.forEach((x) => x.remove())
      marks.current = []
      map.current?.remove()
      map.current = null
    }
  }, [])

  // Draw the faint routes, the picked one on top, its two ends and the dot of whoever is out on it.
  useEffect(() => {
    const m = map.current
    const ml = lib.current
    if (!ready || !m || !ml) return
    const others = collection(visible.filter((r) => r.id !== route?.id))
    const mine = collection(route ? [route] : [])
    const color = route ? interestOf(route.kind).color : '#1f7aff'
    const ctx = m.getSource('routes-ctx') as unknown as { setData: (d: unknown) => void } | undefined
    if (ctx) {
      ctx.setData(others)
      ;(m.getSource('route-sel') as unknown as { setData: (d: unknown) => void }).setData(mine)
      m.setPaintProperty('route-sel', 'line-color', color)
    } else {
      m.addSource('routes-ctx', { type: 'geojson', data: others })
      m.addSource('route-sel', { type: 'geojson', data: mine })
      const round = { 'line-cap': 'round', 'line-join': 'round' } as const
      m.addLayer({ id: 'routes-ctx', type: 'line', source: 'routes-ctx', layout: round, paint: { 'line-color': '#7b86a8', 'line-width': 3, 'line-opacity': 0.45 } })
      m.addLayer({ id: 'route-sel-casing', type: 'line', source: 'route-sel', layout: round, paint: { 'line-color': dark ? '#1c1c1f' : '#ffffff', 'line-width': 9, 'line-opacity': 0.95 } })
      m.addLayer({ id: 'route-sel', type: 'line', source: 'route-sel', layout: round, paint: { 'line-color': color, 'line-width': 5 } })
    }

    marks.current.forEach((x) => x.remove())
    marks.current = []
    if (route) {
      const end = (at: [number, number], label: string, solid: boolean) => {
        const el = document.createElement('div')
        el.setAttribute('aria-label', label)
        el.className = 'size-3.5 rounded-full border-[3px] shadow-md'
        el.style.cssText = `background:${solid ? color : '#fff'};border-color:${solid ? '#fff' : color}`
        marks.current.push(new ml.Marker({ element: el }).setLngLat(at).addTo(m))
      }
      end(route.line[0], 'Start', false)
      end(route.line[route.line.length - 1], 'End', true)
      if (route.outNow > 0 && route.progress !== undefined) {
        const el = document.createElement('div')
        el.className = 'flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[0.6875rem] font-bold text-neutral-900 shadow-lg'
        el.innerHTML = `<span style="width:8px;height:8px;border-radius:9999px;background:#22c55e;display:inline-block"></span>${route.outNow} out now`
        marks.current.push(new ml.Marker({ element: el }).setLngLat(pointAlong(route.line, route.progress)).addTo(m))
      }
      const b = new ml.LngLatBounds(route.line[0], route.line[0])
      route.line.forEach((p) => b.extend(p))
      m.resize()
      m.fitBounds(b, { padding: 56, maxZoom: 16, duration: 600 })
    }
  }, [ready, visible, route, dark])

  return (
    <div className="space-y-3">
      <div className="relative h-[17rem] overflow-hidden rounded-[1.75rem] shadow-[0_14px_30px_-14px_rgba(40,60,120,0.4)]">
        <div className="absolute inset-0">
          <div ref={box} className="size-full" />
        </div>
        <GlassRim dark={dark} radius={28} />
        {!ready && !failed && <p className="absolute inset-0 flex items-center justify-center text-sm text-ink-2">Loading the map…</p>}
        {failed && !ready && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-ink-2">The map needs a connection. The list still works.</p>}
      </div>

      <div role="group" aria-label="Filter by activity" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {FILTERS.map((f) => {
          const on = filter === f.id
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={on}
              onClick={() => {
                haptics.select()
                setFilter(f.id)
                setSelected(routes.find((r) => f.id === 'all' || r.kind === f.id)?.id ?? null)
              }}
              className="min-h-10 shrink-0 rounded-full px-4 text-sm font-medium outline-none transition-[background-color,color] duration-200 focus-visible:ring-2 active:scale-95"
              style={on ? { background: 'var(--ink)', color: 'var(--bg)' } : { background: 'color-mix(in oklab, var(--ink) 6%, transparent)', color: 'var(--ink)' }}
            >
              {f.label}
            </button>
          )
        })}
      </div>

      <ul aria-label="Places to go" className="space-y-2">
        {visible.map((r) => {
          const on = r.id === route?.id
          const color = interestOf(r.kind).color
          return (
            <li key={r.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => {
                  haptics.select()
                  setSelected(on ? null : r.id)
                }}
                className="glass-card flex w-full items-center gap-3 rounded-3xl p-3 text-start outline-none transition-[box-shadow,background-color] duration-200 focus-visible:ring-2 active:scale-[0.99]"
                style={on ? { background: `color-mix(in oklab, ${color} 12%, var(--glass-strong-bg))`, boxShadow: `inset 0 0 0 1.5px ${color}` } : undefined}
              >
                <span
                  className="flex size-12 shrink-0 items-center justify-center rounded-2xl"
                  style={{ background: on ? `linear-gradient(145deg, color-mix(in oklab, ${color} 70%, white), ${color})` : `color-mix(in oklab, ${color} 16%, transparent)`, color: on ? '#fff' : `color-mix(in oklab, ${color} 80%, var(--ink))` }}
                >
                  <AnimatedKindIcon kind={r.kind} size={22} play={on} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.name}</span>
                  <span className="block truncate text-sm text-ink-2">
                    {r.km} km · {r.feel}
                  </span>
                  <span className="mt-1 flex items-center gap-2 text-xs text-ink-2">
                    <span className="inline-flex items-center gap-1">
                      <span className="size-1.5 rounded-full" style={{ background: r.outNow > 0 ? '#22c55e' : 'color-mix(in oklab, var(--ink) 30%, transparent)' }} aria-hidden="true" />
                      {r.outNow > 0 ? `${r.outNow} out now` : `Best ${r.best}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{walkMinutes(r.km * 1.2)} min away</span>
                  </span>
                </span>
                <span className="flex shrink-0 -space-x-2" aria-label={`${r.regulars.length} regulars`}>
                  {r.regulars.slice(0, 3).map((id) => {
                    const p = personById(id)
                    return p ? (
                      <span key={id} className="block size-7 overflow-hidden rounded-full ring-2 ring-[var(--bg)]">
                        <PersonAvatar person={p} size="fill" />
                      </span>
                    ) : null
                  })}
                </span>
              </button>
            </li>
          )
        })}
        {visible.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-2">Nothing here yet.</li>}
      </ul>
    </div>
  )
}
