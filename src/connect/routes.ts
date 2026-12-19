import type { InterestId } from './data'

/**
 * Sample places to walk, run, stretch or train near Bandra West, with the line each one follows, when it is at its best and who usually goes.
 * Like the rest of Connect this is made-up data until there is a server; the lines are drawn by eye, not surveyed.
 */
export interface Route {
  id: string
  name: string
  kind: InterestId
  /** One way, in km. */
  km: number
  /** What the place is like, in a few words. */
  feel: string
  /** When it is liveliest. */
  best: string
  /** People who usually go there (ids from the sample people). */
  regulars: string[]
  /** How many are on it right now, and how far along the busiest of them is (0 to 1). */
  outNow: number
  progress?: number
  /** [longitude, latitude] points along the way. */
  line: [number, number][]
}

export const ROUTES: Route[] = [
  {
    id: 'carter', name: 'Carter Road promenade', kind: 'running', km: 2.4, feel: 'Flat, sea-facing, lit till late', best: 'Sun 6:30 am',
    regulars: ['meera', 'tara', 'rohan'], outNow: 3, progress: 0.58,
    line: [[72.8226, 19.0712], [72.8229, 19.0684], [72.8235, 19.0656], [72.8247, 19.0631], [72.8262, 19.0606], [72.8274, 19.0585]],
  },
  {
    id: 'bandstand', name: 'Bandstand sea walk', kind: 'walking', km: 1.6, feel: 'Rocks, sunset and chai at the end', best: 'Evenings, 6 pm',
    regulars: ['sana', 'imran'], outNow: 2, progress: 0.35,
    line: [[72.8204, 19.0463], [72.8199, 19.0446], [72.8201, 19.0428], [72.8211, 19.0411], [72.8224, 19.0398], [72.8236, 19.0391]],
  },
  {
    id: 'joggers', name: 'Joggers Park loop', kind: 'running', km: 0.9, feel: 'Shaded loop, easy on the knees', best: 'Wed 6:15 am',
    regulars: ['meera', 'kabir'], outNow: 0,
    line: [[72.8238, 19.0641], [72.8247, 19.0638], [72.8252, 19.0629], [72.8247, 19.0620], [72.8237, 19.0617], [72.8229, 19.0625], [72.8231, 19.0636], [72.8238, 19.0641]],
  },
  {
    id: 'roof', name: 'Rooftop yoga, Pali Hill', kind: 'yoga', km: 0.6, feel: 'Open-air, mats provided', best: 'Sat 7 am',
    regulars: ['meera', 'nisha'], outNow: 0,
    line: [[72.8283, 19.0655], [72.8291, 19.0650], [72.8298, 19.0644]],
  },
  {
    id: 'gym', name: 'Cult Bandra to Hill Road', kind: 'gym', km: 1.1, feel: 'Warm-up jog, then weights', best: 'Mon, Wed, Fri 7 pm',
    regulars: ['kabir', 'imran'], outNow: 1, progress: 0.8,
    line: [[72.8316, 19.0563], [72.8312, 19.0577], [72.8305, 19.0591], [72.8298, 19.0603], [72.8289, 19.0615]],
  },
]

/** The point a fraction (0 to 1) of the way along a line, by distance. */
export function pointAlong(line: [number, number][], t: number): [number, number] {
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < line.length; i++) {
    const d = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
    seg.push(d)
    total += d
  }
  let want = Math.min(1, Math.max(0, t)) * total
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const k = seg[i] === 0 ? 0 : want / seg[i]
      return [line[i][0] + (line[i + 1][0] - line[i][0]) * k, line[i][1] + (line[i + 1][1] - line[i][1]) * k]
    }
    want -= seg[i]
  }
  return line[line.length - 1]
}

/** The sample routes moved so they start where the person really is: every line shifted by how far the real place is from the sample one. */
export function shiftRoutes(routes: Route[], dx: number, dy: number): Route[] {
  if (dx === 0 && dy === 0) return routes
  return routes.map((r) => ({ ...r, line: r.line.map(([x, y]) => [x + dx, y + dy] as [number, number]) }))
}
