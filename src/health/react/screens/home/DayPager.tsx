import { useLayoutEffect, useReducer, useRef, type ReactNode } from 'react'
import { useToday } from '../../../../data/useToday'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { dayKey } from '../../../core/util'
import * as Food from '../../../data/food'
import { calorieGoal, macroTargets } from '../../../data/goals'
import type { AppData } from '../../../data/health'
import { fmtMinutes } from '../../../data/metrics'
import { spo2Level } from '../../../data/spo2'
import { LEVELS, levelOf } from '../../../data/stress'
import { stepGoal } from '../../../data/walking'
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../../../data/water'
import { HealthIcon } from '../../../ui/HealthIcon'
import { HMeter } from '../../ui'
import { BigRingCard, KitCard, LEVEL_TONE, MiniRingCard, Ring } from '../../kit'
import { homeUi, mealsOf, stepsOn, useHomeUi } from './homeData'

const r0 = (n: number) => Math.round(n).toLocaleString()
/** How far the pages are apart, in pixels (the `gap-3` below). */
const GAP = 12
const PAGES = ['Calories', 'Body signals', 'Movement and water']

const calm = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

function Row({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <div className={`grid gap-3 ${cols === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>{children}</div>
}

// ---------- page one: calories and macros ----------

function PageCalories({ day }: { day: Date }) {
  const goal = calorieGoal()
  const t = macroTargets(goal)
  const tot = Food.totalsOf(mealsOf(day))
  const left = goal - tot.kcal
  const over = left < 0
  const macro = (name: string, v: number, target: number, tone: string, icon: 'meat' | 'flower' | 'droplet') => (
    <MiniRingCard key={name} value={`${r0(Math.abs(target - v))}g`} label={`${name} ${v > target ? 'over' : 'left'}`} pct={v / target} tone={tone} icon={icon} over={v > target} />
  )
  return (
    <div className="grid gap-3">
      <BigRingCard
        value={r0(Math.abs(left))}
        label={over ? 'Calories over' : 'Calories left'}
        sub={`${r0(tot.kcal)} eaten of ${r0(goal)}`}
        pct={tot.kcal / goal}
        tone={over ? 'var(--critical)' : 'var(--accent)'}
        icon="flame"
      />
      <Row>
        {macro('Protein', tot.protein, t.protein, '#e0523f', 'meat')}
        {macro('Carbs', tot.carbs, t.carbs, '#d9730d', 'flower')}
        {macro('Fat', tot.fat, t.fat, '#3b82c4', 'droplet')}
      </Row>
    </div>
  )
}

// ---------- page two: body signals ----------

/** How stressed, as a number and a word, on a bar from relaxed to high with a marker where it is. */
function StressLine({ score, linked }: { score: number | null; linked: boolean }) {
  const lv = score !== null ? levelOf(score) : null
  const word = lv !== null ? LEVELS[lv] : ''
  return (
    <KitCard slug="stress" go={linked ? 'heart' : undefined} goLabel={score !== null ? `Body stress ${Math.round(score)}, ${word}. Open Heart` : undefined}>
      <span className="text-sm font-medium text-ink-2">Body stress</span>
      <p className="mt-1 flex items-baseline gap-2.5">
        <b className="num text-3xl tracking-tight text-ink">{score !== null ? Math.round(score) : '–'}</b>
        {word && (
          <em className="rounded-full bg-surface-2 px-2.5 py-0.5 text-sm font-semibold not-italic text-ink">
            <span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-full align-baseline" style={{ background: LEVEL_TONE[lv ?? 0] }} />
            {word}
          </em>
        )}
      </p>
      <div aria-hidden="true" className="relative mt-3 h-2.5 rounded-full" style={{ background: `linear-gradient(to right in oklab, ${LEVEL_TONE.join(', ')})`, opacity: score === null ? 0.35 : 1 }}>
        {score !== null && <i className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-surface shadow-[0_0_0_2px_var(--ink)]" style={{ left: `${Math.min(98, Math.max(2, score))}%` }} />}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-ink-2">
        <span>Relaxed</span>
        <span>High</span>
      </div>
    </KitCard>
  )
}

function PageBody({ data, day, today }: { data: AppData; day: Date; today: boolean }) {
  const sl = data.sleep.filter((s) => dayKey(new Date(s.end)) === dayKey(day)).sort((a, b) => b.asleepMinutes - a.asleepMinutes)[0]
  const rhr = today ? data.byId.get('restingHeartRate')?.latest : undefined
  const ox = today && data.spo2 ? data.spo2.latest.value : null
  const st = today && data.stress ? (data.stress.today ?? data.stress.now?.score ?? null) : null
  return (
    <div className="grid gap-3">
      <Row>
        <MiniRingCard value={sl ? fmtMinutes(sl.asleepMinutes) : '–'} label="Slept" pct={sl ? sl.asleepMinutes / 450 : 0} tone="var(--h-sleep)" icon="moon" />
        <MiniRingCard value={rhr ? `${Math.round(rhr.value)}` : '–'} label="Resting bpm" pct={rhr ? 1 : 0} tone="var(--h-heart)" icon="pulse" />
        <MiniRingCard value={ox !== null ? `${Math.round(ox)}%` : '–'} label="Blood oxygen" pct={ox !== null ? ox / 100 : 0} tone={ox !== null ? LEVEL_TONE[spo2Level(ox)] : 'var(--h-body)'} icon="wind" />
      </Row>
      <StressLine score={st} linked={today && st !== null} />
    </div>
  )
}

// ---------- page three: movement and water ----------

function PageMove({ data, day, today, redraw }: { data: AppData; day: Date; today: boolean; redraw: () => void }) {
  const steps = stepsOn(data, day)
  const goal = stepGoal()
  const burned = today ? data.byId.get('calories')?.today : null
  const ml = waterOn(day)
  const change = (by: number) => {
    addWater(day, by)
    redraw()
    requestRefresh()
  }
  return (
    <div className="grid gap-3">
      <Row cols={2}>
        <KitCard slug="activity" wide={false} go="activity" goLabel={`Steps ${steps === null ? 'not recorded' : r0(steps)} of ${r0(goal)}. Open Activity`}>
          <section aria-label={today ? 'Steps today' : 'Steps'} className="grid content-start gap-0.5">
            <p>
              <b className="num text-2xl tracking-tight text-ink">{steps === null ? '–' : r0(steps)}</b>
              <small className="text-sm text-ink-2">{` /${r0(goal)}`}</small>
            </p>
            <span className="text-[0.8125rem] font-semibold text-ink-2">{today ? 'Steps today' : 'Steps'}</span>
            <Ring pct={(steps ?? 0) / goal} size={92} stroke={9} tone="var(--h-activity)" className="mx-auto mt-3">
              <span aria-hidden="true" className="text-ink">
                <HealthIcon name="steps" size={22} />
              </span>
            </Ring>
          </section>
        </KitCard>
        <KitCard slug="activity" wide={false}>
          <section aria-label="Calories burned" className="grid content-start gap-0.5">
            <p className="flex items-center gap-1.5 text-ink">
              <span aria-hidden="true" className="text-[#e0523f]">
                <HealthIcon name="flame" size={22} />
              </span>
              <b className="num text-2xl tracking-tight">{burned ? r0(burned) : '–'}</b>
            </p>
            <span className="text-[0.8125rem] font-semibold text-ink-2">Calories burned</span>
            <span className="mt-1 text-sm text-ink-2">{today ? 'Active energy from movement' : 'Shown for today'}</span>
          </section>
        </KitCard>
      </Row>
      <KitCard slug="water">
        <section aria-label="Water" className="grid gap-2.5">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[var(--h-water)]">
              <HealthIcon name="droplet" size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <span className="block text-[0.8125rem] font-semibold text-ink-2">Water</span>
              <p>
                <b className="num text-xl text-ink">{r0(ml)}</b>
                <small className="text-sm text-ink-2">{` ml of ${r0(WATER_GOAL)}`}</small>
              </p>
            </div>
            {ml > 0 && (
              <button
                type="button"
                aria-label={`Remove ${WATER_STEP} ml of water`}
                onClick={() => {
                  haptics.select()
                  change(-WATER_STEP)
                }}
                className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xl font-semibold text-ink active:opacity-70"
              >
                −
              </button>
            )}
            <button
              type="button"
              aria-label={`Add ${WATER_STEP} ml of water`}
              onClick={() => {
                haptics.tap()
                change(WATER_STEP)
              }}
              className="relative z-10 min-h-11 shrink-0 rounded-full bg-btn px-4 text-sm font-semibold text-btn-ink active:opacity-80"
            >
              Log water
            </button>
          </div>
          <HMeter label={`Water, ${r0(ml)} of ${r0(WATER_GOAL)} ml`} fraction={ml / WATER_GOAL} tone="var(--h-water)" />
        </section>
      </KitCard>
    </div>
  )
}

// ---------- the pager ----------

/**
 * Three swipeable pages for the selected day: calories and macros, body signals, movement and water. They sit side by side and snap
 * (the page itself keeps its sideways drags away from the Overview / Timeline pager, which lets a scrolling row have its gesture). The dots
 * under them say which page is open and move to one when tapped. The page that was open is kept while the app is open.
 */
export function DayPager({ data }: { data: AppData }) {
  const today = useToday()
  const { day, page } = useHomeUi()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const track = useRef<HTMLDivElement>(null)
  const queued = useRef(false)
  const isToday = dayKey(day) === dayKey(today)

  const widthOf = () => (track.current?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0
  const moveTo = (i: number, smooth: boolean) => {
    const el = track.current
    if (!el) return
    const left = i * (widthOf() + GAP)
    if (typeof el.scrollTo === 'function') el.scrollTo({ left, behavior: smooth && !calm() ? 'smooth' : 'auto' })
    else el.scrollLeft = left
  }

  // Open on the page that was open.
  useLayoutEffect(() => {
    moveTo(homeUi.page, false)
  }, [])

  const onScroll = () => {
    if (queued.current) return
    queued.current = true
    requestAnimationFrame(() => {
      queued.current = false
      const w = widthOf() + GAP
      if (w <= GAP) return
      homeUi.setPage(Math.max(0, Math.min(PAGES.length - 1, Math.round((track.current?.scrollLeft ?? 0) / w))))
    })
  }

  return (
    <section aria-label="Your day" className="mt-4">
      <div ref={track} role="group" aria-label="Day summary pages, swipe sideways" onScroll={onScroll} className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-5 pb-2 pt-0.5 [scroll-padding-inline:1.25rem] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div role="group" aria-roledescription="page" aria-label={`1 of 3, ${PAGES[0]}`} className="w-full shrink-0 snap-center">
          <PageCalories day={day} />
        </div>
        <div role="group" aria-roledescription="page" aria-label={`2 of 3, ${PAGES[1]}`} className="w-full shrink-0 snap-center">
          <PageBody data={data} day={day} today={isToday} />
        </div>
        <div role="group" aria-roledescription="page" aria-label={`3 of 3, ${PAGES[2]}`} className="w-full shrink-0 snap-center">
          <PageMove data={data} day={day} today={isToday} redraw={redraw} />
        </div>
      </div>
      <div className="flex justify-center gap-4 pt-1.5">
        {PAGES.map((name, i) => (
          <button
            key={name}
            type="button"
            aria-label={`Page ${i + 1} of ${PAGES.length}`}
            aria-current={i === page}
            onClick={() => {
              haptics.select()
              moveTo(i, true)
              homeUi.setPage(i)
            }}
            className={`relative size-2 rounded-full transition-colors before:absolute before:-inset-3.5 before:content-[''] motion-reduce:transition-none ${i === page ? 'bg-ink' : 'bg-line'}`}
          />
        ))}
      </div>
    </section>
  )
}
