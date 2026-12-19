/**
 * What the body screens share: which layer is shown and which part is picked (kept while the app is open, as the old app did), the
 * scores behind the colours, and how each part is painted. The same body is drawn on Home and, full size, on its own page.
 */
import { useSyncExternalStore } from 'react'
import { DAY, dayKey, num } from '../../core/util'
import { assess } from '../../data/gaps'
import type { Assessment } from '../../data/gaps'
import type { AppData } from '../../data/health'
import { NOTE_COLOR, STATUS_COLOR, computeScores, layerView } from '../../data/layers'
import type { Layer, LayerView, Scores } from '../../data/layers'
import { drivers, pinnedDrivers } from '../../data/drivers'
import type { Driver } from '../../data/drivers'
import { REGION } from '../../data/nutrients'
import type { RegionId } from '../../data/nutrients'
import { aiTags } from '../../data/summary'
import { weightPoints } from '../../data/weight'
import type { BodyPin, RegionLook } from '../../body/bodyViewer'

interface BodyUi {
  layer: Layer
  selected: RegionId | null
}

let snapshot: BodyUi = { layer: 'overview', selected: null }
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
const set = (next: Partial<BodyUi>) => {
  snapshot = { ...snapshot, ...next }
  for (const fn of listeners) fn()
}

/** The layer and the picked part, shared by every body on screen. Re-reads when either changes. */
export const useBodyUi = (): BodyUi => useSyncExternalStore(subscribe, () => snapshot)
export const bodyUi = {
  get layer() {
    return snapshot.layer
  },
  get selected() {
    return snapshot.selected
  },
  setLayer: (layer: Layer) => set({ layer }),
  /** Pick a part (the body flies to it), or null for the whole body. */
  select: (selected: RegionId | null) => set({ selected }),
}

export interface BodyState {
  a: Assessment
  scores: Scores
  view: LayerView
  /** Everything with data that is affecting the body (sleep, walking, food, heart, stress, oxygen, water), each pointing at a part. */
  drivers: Driver[]
}

export function bodyState(d: AppData | null, layer: Layer): BodyState {
  const a = assess(d)
  const scores = computeScores(d, a)
  return { a, scores, view: layerView(layer, scores, a), drivers: drivers(d, scores) }
}

/** Most pointers on the body at once: what is affecting it, then the AI summary's labels. More than this covers the body. */
const MAX_PINS = 5

/** The pointers on the body for what is affecting it: a label on a part with the figure and the verdict. Amber to look at, green going well. */
export function driverPins(list: Driver[], opts: PaintOptions = {}): BodyPin[] {
  return pinnedDrivers(list, MAX_PINS).map((x, i) => ({
    region: x.region,
    title: x.title,
    note: x.value,
    verdict: x.note,
    tone: x.tone,
    ...(opts.glow ? { glow: true, focus: x.region === opts.focus, n: i + 1 } : {}),
  }))
}

/** How the pointers are drawn: as labelled pointers (the default), or as bare glows on the parts, with the one being talked about marked. */
export interface PaintOptions {
  glow?: boolean
  focus?: RegionId | null
}

/** How the body should look for this layer: a colour for each part, and the pointers on it (what drives it, then the AI summary's labels). */
export function bodyPaint(st: BodyState, layer: Layer, opts: PaintOptions = {}): { looks: Record<RegionId, RegionLook>; pins: BodyPin[] } {
  let looks = st.view.looks
  const overview = layer === 'overview'
  const pinned = overview ? pinnedDrivers(st.drivers, MAX_PINS) : []
  // Parts a pointer is on take its tone, so the label and the colour agree: amber and pulsing to watch, green and calm when going well.
  // The AI summary's parts are painted the same way. Health notes keep their colour.
  if (overview && (aiTags.size || pinned.length)) {
    looks = { ...looks }
    const paint = (id: RegionId, watch: boolean) => {
      if (looks[id].color === NOTE_COLOR) return
      looks[id] = watch ? { color: STATUS_COLOR.low, glow: 0.9, pulse: true } : { color: STATUS_COLOR.strong, glow: 0.7, pulse: false }
    }
    for (const [id, t] of aiTags) paint(id, t.level === 'watch')
    for (const x of pinned) paint(x.region, x.tone === 'watch')
  }
  let pins: BodyPin[] = []
  if (overview) {
    const drivenPins = driverPins(st.drivers, opts)
    const taken = new Set<string>(drivenPins.map((p) => p.region))
    // A body that carries no text has only the glows: the AI summary's labels would be the one thing left with words on it.
    const ai: BodyPin[] = [...(opts.glow ? [] : aiTags.values())]
      .filter((t) => !taken.has(t.region))
      .map((t) => ({ region: t.region, title: REGION[t.region].label, note: t.short || t.note.split(/[.,;]/)[0].slice(0, 26), tone: t.level }))
    pins = [...drivenPins, ...ai].slice(0, MAX_PINS)
  }
  return { looks, pins }
}

export function latestWeight(d: AppData | null): { kg: number; change: number | null; series: (number | null)[] } | null {
  // The weights logged in the app count with the ones from Health Connect: one value for each of the last 30 days, a gap where there is none.
  const points = weightPoints(d?.insights?.trends.weight)
  const byDay = new Map(points.map((p) => [p.day, p.kg]))
  const series = Array.from({ length: 30 }, (_, i) => byDay.get(dayKey(new Date(Date.now() - (29 - i) * DAY))) ?? null)
  const have = series.filter(num)
  if (!have.length) {
    const last = points[points.length - 1]
    return last ? { kg: last.kg, change: null, series } : null
  }
  return { kg: have[have.length - 1], change: have.length > 1 ? have[have.length - 1] - have[0] : null, series }
}

export const pct = (v: number) => `${Math.round(v * 100)}%`
