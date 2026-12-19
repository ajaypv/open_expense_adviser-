import * as ml from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { streetStyle } from '@/connect/streetStyle'
import type { JournalRoutePoint } from '../data/journal/types'

export interface JournalMapHandle {
  fit: () => void
  zoomIn: () => void
  zoomOut: () => void
  remove: () => void
}

/** The expense map's street style, with local route geometry instead of spending pins. */
export function drawJournalMap(
  element: HTMLElement,
  points: JournalRoutePoint[],
  events: { ready: () => void; error: (message: string) => void },
): JournalMapHandle {
  if (points.length < 2) throw new Error('At least two recorded locations are needed to show a route.')
  const coordinates: [number, number][] = points.map(({ lat, lng }) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new Error('This route contains an invalid location.')
    }
    return [lng, lat]
  })
  const preferredTheme = matchMedia('(prefers-color-scheme: dark)')
  const style = (): ml.StyleSpecification => {
    const root = document.documentElement
    const dark = root.classList.contains('dark') || root.dataset.theme === 'dark' ||
      (!root.dataset.theme && preferredTheme.matches)
    const base = streetStyle(dark)
    // WebGL paint cannot resolve CSS variables; resolve the app's semantic tokens in this scope.
    const probe = document.createElement('span')
    probe.className = 'text-accent-500 bg-background-primary-default'
    element.append(probe)
    const computed = getComputedStyle(probe)
    const routeColor = computed.color
    const casingColor = computed.backgroundColor
    probe.remove()
    return {
      ...base,
      sources: {
        ...base.sources,
        'journal-route': {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } },
        },
      },
      layers: [
        ...base.layers,
        {
          id: 'journal-route-casing', type: 'line', source: 'journal-route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': casingColor, 'line-width': 9 },
        },
        {
          id: 'journal-route-line', type: 'line', source: 'journal-route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': routeColor, 'line-width': 5 },
        },
      ],
    }
  }

  ml.setWorkerUrl(workerUrl)
  const map = new ml.Map({
    container: element, style: style(), center: coordinates[0], zoom: 14,
    minZoom: 2, maxZoom: 19, cooperativeGestures: false, scrollZoom: false,
    pitchWithRotate: false, dragRotate: false, fadeDuration: 0,
    attributionControl: { compact: false },
  })
  const bounds = new ml.LngLatBounds(coordinates[0], coordinates[0])
  coordinates.forEach((coordinate) => bounds.extend(coordinate))
  const fit = () => {
    map.resize()
    map.fitBounds(bounds, { padding: { top: 88, bottom: 64, left: 48, right: 48 }, maxZoom: 17, duration: 0 })
  }
  const markers = (['Start', 'Finish'] as const).map((label, index) => {
    const marker = document.createElement('span')
    marker.textContent = label
    marker.className = 'rounded-full border border-border-button-default bg-background-primary-default px-3 py-1 text-caption-1-semibold text-text-primary shadow-sm'
    return new ml.Marker({ element: marker, anchor: index === 0 ? 'bottom' : 'top' })
      .setLngLat(index === 0 ? coordinates[0] : coordinates[coordinates.length - 1]).addTo(map)
  })
  const timeout = window.setTimeout(() => events.error('Street tiles are taking too long to load. Your saved route is shown below.'), 15_000)
  map.once('load', () => {
    window.clearTimeout(timeout)
    events.ready()
  })
  map.on('error', (event) => {
    console.error('Journal street map failed', event.error)
    window.clearTimeout(timeout)
    events.error('Street tiles could not be loaded. Check your connection; your saved route is shown below.')
  })
  fit()
  const resize = new ResizeObserver(fit)
  resize.observe(element)
  const changeTheme = () => map.setStyle(style())
  const theme = new MutationObserver(changeTheme)
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-palette'] })
  preferredTheme.addEventListener('change', changeTheme)
  return {
    fit,
    zoomIn: () => map.zoomIn({ duration: 0 }),
    zoomOut: () => map.zoomOut({ duration: 0 }),
    remove: () => {
      window.clearTimeout(timeout)
      resize.disconnect()
      theme.disconnect()
      preferredTheme.removeEventListener('change', changeTheme)
      markers.forEach((marker) => marker.remove())
      map.remove()
    },
  }
}
