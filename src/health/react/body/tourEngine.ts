/**
 * The tour of the body: when the preview opens with the app, the body stands in the middle for a moment, then slides to the left and turns
 * slowly while, on the right, one headline at a time comes in: the overview, then what food, walking, workouts, sleep and the rest are doing
 * to it. For each, the body zooms to the part and the other parts fade back, and a tick of haptic says the headline has changed. A line of
 * segments along the top is the timeline: the ones behind are full, the one in progress fills, the rest wait. Then a summary, and it hands
 * over to the ordinary view (the glows, the story and the day).
 *
 * This is the engine only: which steps there are, and when to move from one to the next. How it looks is `BodyTour.tsx`.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { haptics } from '../../core/haptics'
import { pinnedDrivers } from '../../data/drivers'
import type { Driver, DriverId } from '../../data/drivers'
import type { Layer } from '../../data/layers'
import { REGION, REGIONS } from '../../data/nutrients'
import type { RegionId } from '../../data/nutrients'
import { story } from '../../data/story'
import type { IconName } from '../../ui/icons'
import { bodyUi } from './bodyState'
import type { BodyState } from './bodyState'

/** How long the body stands in the middle before it slides across (the scan-line that plays as it appears takes about this long). */
export const INTRO_MS = 2600
/** How long each headline stays, counting the moment it takes to leave. */
export const STEP_MS = 3000
/** The last stretch of a step, in which its text goes out before the next comes in. */
export const LEAVE_MS = 260
/** The most steps: the overview, up to this many drivers, and the summary. */
const MAX_DRIVER_STEPS = 5

export interface TourStep {
  id: string
  /** Small line over the headline: which part of the day this is. */
  kicker: string
  /** The headline. */
  title: string
  /** The figure, large. */
  value: string
  /** What it means, a line or two. */
  note: string
  tone: 'watch' | 'good'
  icon: IconName
  /** The part the body zooms to; none for the whole body. */
  region: RegionId | null
  /** The layer the body is painted in while this is on (food is painted by nutrition, sleep by recovery, and so on). */
  layer: Layer
  /** The summary has the whole story, in its own words, in place of a figure. */
  summary?: boolean
}

/** Which layer paints the body for a driver: the one whose colours are about the same thing. */
const LAYER_OF: Record<DriverId, Layer> = {
  food: 'nutrition',
  walking: 'activity',
  activity: 'activity',
  sleep: 'recovery',
  heart: 'overview',
  stress: 'overview',
  oxygen: 'overview',
  water: 'overview',
}

/** The order the tour goes in: what is eaten, how the person moves, how they rest, then the rest. */
const TOUR_ORDER: DriverId[] = ['food', 'walking', 'activity', 'sleep', 'heart', 'stress', 'oxygen', 'water']

const KICKER: Record<DriverId, string> = {
  food: 'Nutrition',
  walking: 'Walking',
  activity: 'Workouts',
  sleep: 'Recovery',
  heart: 'Heart',
  stress: 'Stress',
  oxygen: 'Oxygen',
  water: 'Water',
}

/** The steps for what there is to say: the overview, a step for each of the most telling drivers, and the summary. */
export function tourSteps(st: BodyState): TourStep[] {
  const drivers = st.drivers
  if (!drivers.length) return []
  const watch = drivers.filter((d) => d.tone === 'watch').length
  const picked = pinnedDrivers(drivers, MAX_DRIVER_STEPS).sort((a, b) => TOUR_ORDER.indexOf(a.id) - TOUR_ORDER.indexOf(b.id))
  const known = st.a.known.size

  const overview: TourStep = {
    id: 'overview',
    kicker: 'Today',
    title: 'Your day at a glance',
    value: watch ? `${watch} to look at` : 'All going well',
    note: known ? `${known} of ${REGIONS.length} parts have data behind them.` : 'No parts have data behind them yet.',
    tone: watch ? 'watch' : 'good',
    icon: 'sparkles',
    region: null,
    layer: 'overview',
  }
  const steps: TourStep[] = picked.map((d: Driver) => ({
    id: d.id,
    kicker: KICKER[d.id],
    title: d.title,
    value: d.value,
    note: `${REGION[d.region].label}: ${d.note}.`,
    tone: d.tone,
    icon: d.icon,
    region: d.region,
    layer: LAYER_OF[d.id],
  }))
  // The summary is the first two sentences of the story: all three would not fit beside the body.
  const text = story(drivers)
    .map((p) => p.text)
    .join('')
    .split(/(?<=\.)\s+/)
    .slice(0, 2)
    .join(' ')
  const summary: TourStep = {
    id: 'summary',
    kicker: 'In short',
    title: 'Putting it together',
    value: '',
    note: text,
    tone: watch ? 'watch' : 'good',
    icon: 'sparkles',
    region: null,
    layer: 'overview',
    summary: true,
  }
  return [overview, ...steps, summary]
}

/** Where the tour is: waiting in the middle (`intro`), going (`tour`), or over (`done`, the ordinary view). */
export type TourPhase = 'intro' | 'tour' | 'done'

export interface Tour {
  phase: TourPhase
  steps: TourStep[]
  index: number
  /** The last moment of a step, when its text is on its way out. */
  leaving: boolean
  /** Go to a step (tapping its segment in the timeline). */
  jump: (i: number) => void
  /** End the tour now. */
  skip: () => void
  /** Play it again, from the overview, with no waiting in the middle first. */
  replay: () => void
}

/**
 * Runs the tour. `auto` is whether it starts by itself (the first time the preview opens); `active` is whether the preview is on screen at all
 * (a minimised preview ends it). `build` makes the steps from the body's state at the moment the tour starts, so the numbers do not shift
 * under it as the layer is changed from step to step.
 */
export function useBodyTour({ auto, active, build, onDone }: { auto: boolean; active: boolean; build: () => TourStep[]; onDone: () => void }): Tour {
  const [phase, setPhase] = useState<TourPhase>(auto ? 'intro' : 'done')
  const [steps, setSteps] = useState<TourStep[]>([])
  const [index, setIndex] = useState(0)
  const [leaving, setLeaving] = useState(false)
  // The latest of these without making the timers start over each time the caller redraws.
  const latest = useRef({ build, onDone })
  useEffect(() => {
    latest.current = { build, onDone }
  })

  const finish = useCallback(() => {
    bodyUi.setLayer('overview')
    setLeaving(false)
    setPhase('done')
    latest.current.onDone()
  }, [])

  const begin = useCallback(() => {
    const made = latest.current.build()
    if (!made.length) {
      finish()
      return
    }
    setSteps(made)
    setIndex(0)
    setLeaving(false)
    setPhase('tour')
    // The body slides across to the left: a firm tap as it sets off, and a swell of light ones as it travels.
    haptics.medium()
    haptics.burst(3, 110)
  }, [finish])

  // The body stands in the middle first.
  useEffect(() => {
    if (phase !== 'intro' || !active) return
    const timer = window.setTimeout(begin, INTRO_MS)
    return () => window.clearTimeout(timer)
  }, [phase, active, begin])

  // Each step: set the body to it, tick, and move on when its time is up.
  useEffect(() => {
    if (phase !== 'tour' || !active) return
    const step = steps[index]
    if (!step) return
    bodyUi.setLayer(step.layer)
    // The headline changes: a tick, and a tap as its figure arrives. (The camera's zoom to the part has its own, in `BodyCanvas`: a firm tap as
    // it sets off and a light one as it lands.)
    haptics.select()
    const feel = [window.setTimeout(() => haptics.tap(), 280)]
    const out = window.setTimeout(() => setLeaving(true), STEP_MS - LEAVE_MS)
    const next = window.setTimeout(() => {
      setLeaving(false)
      if (index + 1 < steps.length) setIndex(index + 1)
      else {
        haptics.success()
        finish()
      }
    }, STEP_MS)
    return () => {
      window.clearTimeout(out)
      window.clearTimeout(next)
      feel.forEach((id) => window.clearTimeout(id))
    }
  }, [phase, active, steps, index, finish])

  // Minimised mid-way: the tour is over, and the body goes back to the overview.
  useEffect(() => {
    if (!active && phase !== 'done') finish()
  }, [active, phase, finish])

  return {
    phase,
    steps,
    index,
    leaving,
    jump: (i) => {
      if (phase !== 'tour' || i === index || i < 0 || i >= steps.length) return
      setLeaving(false)
      setIndex(i)
    },
    skip: () => {
      if (phase !== 'done') {
        haptics.tap()
        finish()
      }
    },
    replay: () => {
      haptics.tap()
      begin()
    },
  }
}
