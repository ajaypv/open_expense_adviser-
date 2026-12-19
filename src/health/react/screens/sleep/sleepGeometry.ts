/**
 * The numbers behind the sleep drawings, with no drawing in them: where a time sits on a 12-hour clock face, the path of an arc along it,
 * a smooth line through points, and the heart rate during a sleep boiled down to a line and a band.
 */

export const CX = 130
export const CY = 130

const rad = (deg: number) => (deg * Math.PI) / 180
const n1 = (v: number) => Math.round(v * 10) / 10

/** A point `r` from the middle of the face at `deg` degrees clockwise from 12 o'clock. */
export const polar = (r: number, deg: number) => ({ x: n1(CX + r * Math.sin(rad(deg))), y: n1(CY - r * Math.cos(rad(deg))) })

/** Where a moment sits on a 12-hour face: 30 degrees an hour, 12 at the top. */
export function clockDeg(ms: number): number {
  const d = new Date(ms)
  return ((d.getHours() % 12) + d.getMinutes() / 60 + d.getSeconds() / 3600) * 30
}

/** The path of an arc along the face at radius `r`, from `startMs` for `durationMs` (a night is well under 12 hours; a longer one is a full circle). */
export function arcPath(r: number, startMs: number, durationMs: number): string {
  const from = clockDeg(startMs)
  const sweep = Math.min(359.9, (durationMs / 3_600_000) * 30)
  const a = polar(r, from)
  const b = polar(r, from + sweep)
  return `M${a.x} ${a.y}A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${b.x} ${b.y}`
}

export interface Pt {
  x: number
  y: number
}

/** A smooth line through the points (Catmull-Rom turned into cubic curves): "M x y C …". */
export function curve(pts: Pt[]): string {
  if (!pts.length) return ''
  let d = `M${n1(pts[0].x)} ${n1(pts[0].y)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    d += `C${n1(p1.x + (p2.x - p0.x) / 6)} ${n1(p1.y + (p2.y - p0.y) / 6)} ${n1(p2.x - (p3.x - p1.x) / 6)} ${n1(p2.y - (p3.y - p1.y) / 6)} ${n1(p2.x)} ${n1(p2.y)}`
  }
  return d
}

/** The closed shape between an upper line and a lower one, both smooth. */
export function band(upper: Pt[], lower: Pt[]): string {
  if (upper.length < 2 || lower.length < 2) return ''
  const back = curve([...lower].reverse())
  return `${curve(upper)}L${back.slice(1)}Z`
}

export interface HeartPoint {
  /** Milliseconds from the start of the sleep. */
  t: number
  avg: number
  min: number
  max: number
}

export interface HeartSeries {
  points: HeartPoint[]
  /** Average of every reading. */
  avg: number
  /** Lowest and highest of the lines drawn (the band), whole numbers. */
  lo: number
  hi: number
}

/** Readings during a sleep, put into `buckets` equal slices of it, each with its average, lowest and highest. Null when there are too few readings. */
export function heartSeries(samples: { t: number; v: number }[], startMs: number, endMs: number, buckets = 48): HeartSeries | null {
  const inside = samples.filter((s) => Number.isFinite(s.v) && s.v > 0 && s.t >= startMs && s.t <= endMs)
  if (inside.length < 3) return null
  const span = Math.max(1, endMs - startMs)
  const cells: number[][] = Array.from({ length: buckets }, () => [])
  const times: number[][] = Array.from({ length: buckets }, () => [])
  for (const s of inside) {
    const i = Math.min(buckets - 1, Math.floor(((s.t - startMs) / span) * buckets))
    cells[i].push(s.v)
    times[i].push(s.t - startMs)
  }
  const points: HeartPoint[] = []
  cells.forEach((c, i) => {
    if (!c.length) return
    const avg = c.reduce((a, b) => a + b, 0) / c.length
    // The band is the typical spread of the slice: half-way from the average to its lowest and highest, so a single stray reading does not stretch it.
    points.push({ t: times[i].reduce((a, b) => a + b, 0) / c.length, avg, min: avg - (avg - Math.min(...c)) / 2, max: avg + (Math.max(...c) - avg) / 2 })
  })
  if (points.length < 2) return null
  const all = inside.map((s) => s.v)
  return { points, avg: all.reduce((a, b) => a + b, 0) / all.length, lo: Math.floor(Math.min(...points.map((p) => p.min))), hi: Math.ceil(Math.max(...points.map((p) => p.max))) }
}

/** "30m", "1h", "1h 30m": how far into the sleep. */
export function elapsed(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`
}

/** Minutes between the labels under the heart rate chart, so a short sleep has ones every 30 minutes and a long one fewer of them. */
export const tickStep = (totalMinutes: number) => (totalMinutes <= 300 ? 30 : totalMinutes <= 600 ? 60 : 120)

/** The whole hours inside a sleep, as shares (0 to 1) of it and the hour on a 12-hour clock: the labels of the stage chart's axis. */
export function hourTicks(startMs: number, endMs: number): { at: number; hour: number }[] {
  const span = endMs - startMs
  if (span <= 0) return []
  const first = new Date(startMs)
  first.setMinutes(0, 0, 0)
  const out: { at: number; hour: number }[] = []
  for (let t = first.getTime() + 3_600_000; t < endMs; t += 3_600_000) out.push({ at: (t - startMs) / span, hour: new Date(t).getHours() % 12 || 12 })
  return out
}
