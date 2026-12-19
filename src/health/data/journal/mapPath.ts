import type { JournalRoutePoint } from './types'

export function routeSvgPath(points: JournalRoutePoint[], width = 100, height = 48): string {
  if (points.length < 2) return ''
  let minLat = points[0].lat
  let maxLat = points[0].lat
  let minLng = points[0].lng
  let maxLng = points[0].lng
  for (const point of points.slice(1)) {
    minLat = Math.min(minLat, point.lat)
    maxLat = Math.max(maxLat, point.lat)
    minLng = Math.min(minLng, point.lng)
    maxLng = Math.max(maxLng, point.lng)
  }
  const latSpan = maxLat - minLat || 1
  const lngSpan = maxLng - minLng || 1
  const pad = 3
  return points.map((point, index) => {
    const x = pad + ((point.lng - minLng) / lngSpan) * (width - pad * 2)
    const y = pad + ((maxLat - point.lat) / latSpan) * (height - pad * 2)
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`
  }).join(' ')
}
