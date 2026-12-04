/**
 * What the body screens share: which layer is shown and which part is picked (kept while the app is open, as the old app did), the
 * scores behind the colours, and how each part is painted. The same body is drawn on Home and, full size, on its own page.
 */
import { useSyncExternalStore } from 'react'
import { num } from '../../core/util'
import { assess } from '../../data/gaps'
import type { Assessment } from '../../data/gaps'
import type { AppData } from '../../data/health'
import { NOTE_COLOR, STATUS_COLOR, computeScores, layerView } from '../../data/layers'
import type { Layer, LayerView, Scores } from '../../data/layers'
import { REGION } from '../../data/nutrients'
import type { RegionId } from '../../data/nutrients'
import { aiTags } from '../../data/summary'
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
}

export function bodyState(d: AppData | null, layer: Layer): BodyState {
  const a = assess(d)
  const scores = computeScores(d, a)
  return { a, scores, view: layerView(layer, scores, a) }
}

/** How the body should look for this layer: a colour for each part, and the labels the AI summary pinned on it. */
export function bodyPaint(st: BodyState, layer: Layer): { looks: Record<RegionId, RegionLook>; pins: BodyPin[] } {
  let looks = st.view.looks
  // Parts the AI summary pointed at: amber and pulsing to watch, green and calm when going well. Health notes keep their colour.
  if (layer === 'overview' && aiTags.size) {
    looks = { ...looks }
    for (const [id, t] of aiTags) {
      if (looks[id].color === NOTE_COLOR) continue
      looks[id] = t.level === 'watch' ? { color: STATUS_COLOR.low, glow: 0.9, pulse: true } : { color: STATUS_COLOR.strong, glow: 0.7, pulse: false }
    }
  }
  const pins: BodyPin[] =
    layer === 'overview'
      ? [...aiTags.values()].map((t) => ({ region: t.region, title: REGION[t.region].label, note: t.short || t.note.split(/[.,;]/)[0].slice(0, 26), tone: t.level }))
      : []
  return { looks, pins }
}

export function latestWeight(d: AppData | null): { kg: number; change: number | null; series: (number | null)[] } | null {
  const series = d?.insights?.trends.weight ?? []
  const have = series.filter(num)
  if (!have.length) return null
  return { kg: have[have.length - 1], change: have.length > 1 ? have[have.length - 1] - have[0] : null, series }
}

export const pct = (v: number) => `${Math.round(v * 100)}%`
