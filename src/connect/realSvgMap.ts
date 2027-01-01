/**
 * Fetches real nearby streets, parks, water, and buildings from OpenStreetMap's Overpass API
 * and projects them into clean, lightweight SVG geometry matching the pastel walking-app aesthetic.
 * Cached in localStorage per ~1km rounded coordinate for instant repeat loads and offline fallback.
 */

export interface SvgPolyline {
  d: string
  kind: 'major' | 'minor' | 'path' | 'water'
  name?: string
  labelPos?: { x: number; y: number }
}

export interface SvgPolygon {
  d: string
  kind: 'park' | 'water' | 'building'
}

export interface SvgMarker {
  x: number
  y: number
  kind: 'tree' | 'landmark' | 'cafe' | 'temple' | 'school' | 'hospital' | 'shop'
  label?: string
}

export interface RealSvgMapData {
  parks: SvgPolygon[]
  waterPolys: SvgPolygon[]
  buildings: SvgPolygon[]
  roads: SvgPolyline[]
  markers: SvgMarker[]
  fetchedAt: number
}

const CACHE_PREFIX = 'connect.svgMap.v3.'
const CACHE_TTL_MS = 24 * 3_600_000
const VIEW_W = 402
const VIEW_H = 874
const RADIUS_M = 560

interface OsmGeomPt {
  lat: number
  lon: number
}

interface OsmElement {
  type: string
  lat?: number
  lon?: number
  tags?: Record<string, string>
  geometry?: OsmGeomPt[]
}

function projectFactory(centerLat: number, centerLon: number) {
  const latRad = (centerLat * Math.PI) / 180
  const mPerDegLat = 111_320
  const mPerDegLon = 111_320 * Math.cos(latRad)
  // Closer zoom so the neighborhood & streets feel crisp and lively
  const scale = VIEW_H / (RADIUS_M * 1.95)
  return (lat: number, lon: number) => {
    const dx = (lon - centerLon) * mPerDegLon
    const dy = (lat - centerLat) * mPerDegLat
    return {
      x: Math.round((VIEW_W / 2 + dx * scale) * 10) / 10,
      y: Math.round((VIEW_H / 2 - dy * scale) * 10) / 10,
    }
  }
}

function pointsToPath(pts: OsmGeomPt[], proj: (lat: number, lon: number) => { x: number; y: number }, close = false): string {
  if (pts.length < 2) return ''
  let d = ''
  for (let i = 0; i < pts.length; i++) {
    const p = proj(pts[i].lat, pts[i].lon)
    d += i === 0 ? `M${p.x} ${p.y}` : `L${p.x} ${p.y}`
  }
  return close ? `${d}Z` : d
}

function loadCache(key: string): RealSvgMapData | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key)
    if (!raw) return null
    const data = JSON.parse(raw) as RealSvgMapData
    if (Date.now() - data.fetchedAt > CACHE_TTL_MS) return null
    return data
  } catch {
    return null
  }
}

function saveCache(key: string, data: RealSvgMapData) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data))
  } catch {
    /* storage quota exceeded: skip caching silently */
  }
}

export async function fetchRealSvgMap(lat: number, lon: number): Promise<RealSvgMapData | null> {
  const rLat = Math.round(lat * 200) / 200
  const rLon = Math.round(lon * 200) / 200
  const cacheKey = `${rLat}_${rLon}`
  const cached = loadCache(cacheKey)
  if (cached) return cached

  const query = `
[out:json][timeout:14];
(
  way["leisure"~"park|garden|playground|recreation_ground|pitch"](around:${RADIUS_M},${lat},${lon});
  way["landuse"~"grass|forest|meadow|farmland|orchard|village_green|reservoir|basin"](around:${RADIUS_M},${lat},${lon});
  way["natural"~"water|wetland|wood|scrub"](around:${RADIUS_M},${lat},${lon});
  way["water"~"lake|pond|reservoir"](around:1200,${lat},${lon});
  way["waterway"~"river|canal|stream"](around:900,${lat},${lon});
  way["highway"~"primary|secondary|tertiary|residential|living_street|unclassified|footway|path|pedestrian"](around:${RADIUS_M},${lat},${lon});
  way["building"](around:460,${lat},${lon});
  node["natural"="tree"](around:${RADIUS_M},${lat},${lon});
  node["amenity"~"cafe|restaurant|school|college|place_of_worship|hospital|clinic|pharmacy|bank|post_office|marketplace|bus_station|library|fuel"](around:${RADIUS_M},${lat},${lon});
  node["shop"~"supermarket|bakery|convenience"](around:${RADIUS_M},${lat},${lon});
);
out geom qt;
`.trim()

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
    })
    if (!res.ok) return null
    const json = (await res.json()) as { elements?: OsmElement[] }
    const elements = json.elements ?? []
    const proj = projectFactory(lat, lon)

    const parks: SvgPolygon[] = []
    const waterPolys: SvgPolygon[] = []
    const buildings: SvgPolygon[] = []
    const roads: SvgPolyline[] = []
    const markers: SvgMarker[] = []
    const seenLabels = new Set<string>()
    const treePts: Array<{ x: number; y: number }> = []

    for (const el of elements) {
      const tags = el.tags ?? {}

      // Node markers (trees & real local landmarks)
      if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
        const pt = proj(el.lat, el.lon)
        if (pt.x < 10 || pt.x > VIEW_W - 10 || pt.y < 10 || pt.y > VIEW_H - 10) continue
        if (tags.natural === 'tree' && treePts.length < 40) {
          treePts.push(pt)
          markers.push({ x: pt.x, y: pt.y, kind: 'tree' })
        } else if ((tags.amenity || tags.shop) && markers.length < 65) {
          const a = tags.amenity ?? ''
          const kind: SvgMarker['kind'] =
            a === 'cafe' || a === 'restaurant'
              ? 'cafe'
              : a === 'place_of_worship'
                ? 'temple'
                : a === 'school' || a === 'college' || a === 'library'
                  ? 'school'
                  : a === 'hospital' || a === 'clinic' || a === 'pharmacy'
                    ? 'hospital'
                    : tags.shop || a === 'marketplace'
                      ? 'shop'
                      : 'landmark'
          markers.push({
            x: pt.x,
            y: pt.y,
            kind,
            label: tags.name && tags.name.length <= 20 ? tags.name : undefined,
          })
        }
        continue
      }

      const geom = el.geometry
      if (!geom || geom.length < 2) continue

      if (tags.natural === 'water' || tags.natural === 'wetland' || tags.water || tags.landuse === 'reservoir' || tags.landuse === 'basin') {
        if (geom.length >= 3) {
          waterPolys.push({ d: pointsToPath(geom, proj, true), kind: 'water' })
        }
      } else if (tags.leisure || tags.landuse || tags.natural === 'wood' || tags.natural === 'scrub') {
        if (geom.length >= 3) {
          parks.push({ d: pointsToPath(geom, proj, true), kind: 'park' })
          // Drop a cute tree marker at the park center
          const mid = proj(geom[Math.floor(geom.length / 2)].lat, geom[Math.floor(geom.length / 2)].lon)
          if (mid.x > 16 && mid.x < VIEW_W - 16 && mid.y > 40 && mid.y < VIEW_H - 40) {
            markers.push({ x: mid.x, y: mid.y, kind: 'tree' })
          }
        }
      } else if (tags.building) {
        if (geom.length >= 3 && buildings.length < 220) {
          buildings.push({ d: pointsToPath(geom, proj, true), kind: 'building' })
        }
      } else if (tags.waterway) {
        roads.push({ d: pointsToPath(geom, proj, false), kind: 'water' })
      } else if (tags.highway) {
        const hw = tags.highway
        const kind: SvgPolyline['kind'] =
          hw === 'primary' || hw === 'secondary' || hw === 'tertiary'
            ? 'major'
            : hw === 'footway' || hw === 'path' || hw === 'pedestrian'
              ? 'path'
              : 'minor'
        let name: string | undefined
        let labelPos: { x: number; y: number } | undefined
        if (
          kind !== 'path' &&
          tags.name &&
          tags.name.length <= 24 &&
          seenLabels.size < 6 &&
          !seenLabels.has(tags.name)
        ) {
          const mid = proj(geom[Math.floor(geom.length / 2)].lat, geom[Math.floor(geom.length / 2)].lon)
          if (mid.x > 40 && mid.x < VIEW_W - 40 && mid.y > 120 && mid.y < VIEW_H - 180) {
            seenLabels.add(tags.name)
            name = tags.name
            labelPos = mid
          }
        }
        roads.push({ d: pointsToPath(geom, proj, false), kind, name, labelPos })
      }
    }

    if (parks.length === 0 && roads.length === 0 && buildings.length === 0) {
      return null
    }

    // Add gentle deterministic green trees around sparse town edges so the map feels lush & lively
    if (treePts.length < 8) {
      const seedSpots = [
        [52, 198], [76, 224], [344, 212], [362, 246],
        [46, 368], [356, 344], [326, 392], [68, 538],
        [342, 548], [364, 594], [54, 664], [312, 684],
        [142, 184], [278, 178], [164, 634], [254, 646],
      ]
      for (let i = 0; i < seedSpots.length; i++) {
        const [bx, by] = seedSpots[i]
        const jx = ((Math.round(lat * 1000) + i * 37) % 19) - 9
        const jy = ((Math.round(lon * 1000) + i * 53) % 19) - 9
        markers.push({ x: bx + jx, y: by + jy, kind: 'tree' })
      }
    }

    const result: RealSvgMapData = {
      parks,
      waterPolys,
      buildings,
      roads,
      markers,
      fetchedAt: Date.now(),
    }
    saveCache(cacheKey, result)
    return result
  } catch {
    return null
  }
}
