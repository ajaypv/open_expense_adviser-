import type { StyleSpecification, LayerSpecification } from 'maplibre-gl'

/**
 * The street map's look, taken from the Places Map component's own style: the same two palettes, the same layers (no road outlines, buildings only
 * from zoom 16, spaced capitals for districts) over OpenFreeMap's vector tiles, so every colour is the one the reference uses.
 */
const LIGHT = {
  land: '#f4f0ef', commercial: '#feecdf', campus: '#efe5d0', hospital: '#f3dfdf', park: '#b3eaad', parkEdge: '#ffffff', pitch: '#9fe599', water: '#98dcfe',
  building: '#efe9e8', minor: '#dadce6', street: '#d2d6e3', major: '#a4a6c2', rail: '#d8dae5', district: '#666666', city: '#111111', halo: '#ffffff',
}
const DARK: typeof LIGHT = {
  land: '#1c1c1f', commercial: '#262220', campus: '#24231d', hospital: '#2a2023', park: '#1d3322', parkEdge: '#1c1c1f', pitch: '#21402a', water: '#173246',
  building: '#232326', minor: '#2b2c33', street: '#33343d', major: '#4a4c62', rail: '#2b2c33', district: '#a3a3ab', city: '#f5f5f5', halo: '#1c1c1f',
}

const SRC = 'openmaptiles'
const inClass = (...c: string[]) => ['in', ['get', 'class'], ['literal', c]] as never
const grow = (a: number, b: number) => ['interpolate', ['exponential', 1.6], ['zoom'], 11, a, 18, b] as never

export function streetStyle(dark: boolean): StyleSpecification {
  const n = dark ? DARK : LIGHT
  const fill = (id: string, layer: string, filter: unknown, color: string, extra: object = {}): LayerSpecification =>
    ({ id, type: 'fill', source: SRC, 'source-layer': layer, ...(filter ? { filter } : {}), paint: { 'fill-color': color, ...extra } }) as LayerSpecification
  const road = (id: string, classes: string[], color: string, w: [number, number]): LayerSpecification => ({
    id, type: 'line', source: SRC, 'source-layer': 'transportation', filter: inClass(...classes),
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': grow(...w) },
  })

  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { [SRC]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenStreetMap contributors, OpenMapTiles, OpenFreeMap' } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': n.land } },
      fill('landuse-commercial', 'landuse', inClass('commercial', 'retail'), n.commercial),
      fill('landuse-campus', 'landuse', inClass('university', 'college', 'school', 'kindergarten'), n.campus),
      fill('landuse-hospital', 'landuse', ['==', ['get', 'class'], 'hospital'], n.hospital),
      fill('landcover-green', 'landcover', inClass('grass', 'wood', 'farmland'), n.park),
      fill('park', 'park', null, n.park, { 'fill-outline-color': n.parkEdge }),
      fill('landuse-green', 'landuse', inClass('cemetery', 'playground', 'garden'), n.park),
      fill('landuse-pitch', 'landuse', inClass('pitch', 'stadium'), n.pitch),
      fill('water', 'water', null, n.water),
      { id: 'waterway', type: 'line', source: SRC, 'source-layer': 'waterway', paint: { 'line-color': n.water, 'line-width': grow(1, 4) } },
      { ...fill('building', 'building', null, n.building, { 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 16, 0, 17, 1] }), minzoom: 16 } as LayerSpecification,
      road('road-minor', ['minor', 'service', 'track'], n.minor, [0.6, 9]),
      road('road-street', ['secondary', 'tertiary'], n.street, [1, 13]),
      road('road-major', ['primary', 'trunk', 'motorway'], n.major, [1.6, 16]),
      {
        id: 'rail', type: 'line', source: SRC, 'source-layer': 'transportation',
        filter: ['all', ['==', ['get', 'class'], 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']] as never,
        paint: { 'line-color': n.rail, 'line-width': grow(0.6, 2.5) },
      },
      {
        id: 'place-district', type: 'symbol', source: SRC, 'source-layer': 'place', filter: inClass('suburb', 'quarter', 'neighbourhood'),
        layout: {
          'text-field': ['upcase', ['coalesce', ['get', 'name:en'], ['get', 'name']]],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 16, 15],
          'text-letter-spacing': 0.18, 'text-max-width': 8, 'text-padding': 24,
        },
        paint: { 'text-color': n.district, 'text-halo-color': n.halo, 'text-halo-width': 1.5 },
      },
      {
        id: 'place-city', type: 'symbol', source: SRC, 'source-layer': 'place', filter: ['==', ['get', 'class'], 'city'],
        layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 18, 15, 26] },
        paint: { 'text-color': n.city, 'text-halo-color': n.halo, 'text-halo-width': 2 },
      },
    ],
  }
}
