// @vitest-environment jsdom
import '../../test/dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { drawJournalMap } from './journalMap'
import type { MapOptions, StyleSpecification } from 'maplibre-gl'

const api = vi.hoisted(() => ({
  create: vi.fn<(options: MapOptions) => void>(),
  style: vi.fn<(style: StyleSpecification) => void>(),
  remove: vi.fn(), fit: vi.fn(), marker: vi.fn(), removeMarker: vi.fn(),
}))
vi.mock('maplibre-gl', () => ({
  setWorkerUrl: vi.fn(),
  Map: class {
    constructor(options: MapOptions) { api.create(options) }
    once() { return this }
    on() { return this }
    resize() {}
    fitBounds = api.fit
    setStyle = api.style
    zoomIn() {}
    zoomOut() {}
    remove = api.remove
  },
  LngLatBounds: class {
    extend() { return this }
  },
  Marker: class {
    setLngLat(coordinates: [number, number]) { api.marker(coordinates); return this }
    addTo() { return this }
    remove = api.removeMarker
  },
}))

beforeEach(() => vi.clearAllMocks())

describe('Journal street route renderer', () => {
  it('keeps recorded longitude/latitude and endpoints over the shared streets, including after theme changes', async () => {
    const element = document.createElement('div')
    document.body.append(element)
    const points = [{ tMs: 0, lat: 12.97, lng: 77.59 }, { tMs: 1000, lat: 12.98, lng: 77.60 }]
    const handle = drawJournalMap(element, points, { ready: vi.fn(), error: vi.fn() })
    try {
      const style = api.create.mock.calls[0][0].style as StyleSpecification
      expect(style.sources.openmaptiles).toMatchObject({ url: 'https://tiles.openfreemap.org/planet' })
      expect(style.sources['journal-route']).toMatchObject({
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [[77.59, 12.97], [77.60, 12.98]] } },
      })
      expect(api.marker.mock.calls).toEqual([[[77.59, 12.97]], [[77.60, 12.98]]])
      document.documentElement.classList.add('dark')
      await Promise.resolve()
      expect(api.style.mock.lastCall?.[0].sources['journal-route']).toEqual(style.sources['journal-route'])
    } finally {
      handle.remove()
      document.documentElement.classList.remove('dark')
      element.remove()
    }
    expect(api.remove).toHaveBeenCalledOnce()
    expect(api.removeMarker).toHaveBeenCalledTimes(2)
  })

  it('rejects invalid coordinates before creating a street map', () => {
    expect(() => drawJournalMap(document.createElement('div'), [
      { tMs: 0, lat: 12, lng: 77 },
      { tMs: 1000, lat: Number.NaN, lng: 77 },
    ], { ready: vi.fn(), error: vi.fn() })).toThrow('invalid location')
    expect(api.create).not.toHaveBeenCalled()
  })
})
