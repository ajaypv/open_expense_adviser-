/**
 * The expanded body: the same 3D body as Home, full size, with a layer for each thing the app knows (food, activity, sleep, health
 * notes), the reason behind each part, what is still missing, and weight. Educational only, see the notes at the bottom.
 */
import { useCallback, useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react'
import { haptics } from '../../core/haptics'
import { requestRefresh } from '../../core/events'
import { app } from '../../core/store'
import { prefersReducedMotion, r0 } from '../../core/util'
import { activityReasons } from '../../data/activityMap'
import { fmtAmount, levelOf, proteinTarget, topSources } from '../../data/coverage'
import type { RegionCover } from '../../data/coverage'
import { FOOD_DAYS_NEEDED } from '../../data/gaps'
import type { ActionId } from '../../data/gaps'
import { LAYERS, NOTE_COLOR, STATUS_COLOR, statusOf } from '../../data/layers'
import type { Status } from '../../data/layers'
import { NUTRIENT, REGION, REGIONS } from '../../data/nutrients'
import type { RegionId } from '../../data/nutrients'
import { activeNotes } from '../../data/records'
import { aiTags } from '../../data/summary'
import { currentWeek } from '../../data/week'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HCard, HCardHead, HIconButton, HMeter, HSheet } from '../ui'
import { runBodyAction } from '../body/actions'
import { BodyCanvas } from '../body/BodyCanvas'
import { bodyPaint, bodyState, bodyUi, latestWeight, pct, useBodyUi } from '../body/bodyState'
import type { BodyState } from '../body/bodyState'
import { DriverList } from '../body/DriverList'
import { LayerPills } from '../body/LayerPills'
import { Sparkline } from '../body/Sparkline'
import type { SheetViewProps } from './index'

const WORD: Record<Status, string> = { strong: 'Well supported', ok: 'Fairly supported', low: 'Needs attention', none: 'Not scored' }

const list = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

function SrcLink({ text, href }: { text: string; href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-block min-h-6 text-sm font-medium text-ink underline underline-offset-2">
      {text}
    </a>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-3 flex flex-col gap-1.5">
      <h3 className="text-[0.8125rem] font-semibold uppercase tracking-wider text-ink-2">{title}</h3>
      {children}
    </div>
  )
}

const Sub = ({ children }: { children: ReactNode }) => <p className="text-[0.9375rem] leading-6 text-ink-2">{children}</p>

/** The fine print at the foot of the page: smaller and quieter than the text above it. */
const Fine = ({ children }: { children: ReactNode }) => <p className="text-xs leading-5 text-ink-2">{children}</p>

export default function BodySheet({ onClose }: SheetViewProps) {
  const { data, version } = useHealth()
  const { openSheet } = useHealthUi()
  const { layer, selected } = useBodyUi()
  const detail = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)

  // The body shrinks as the page is scrolled: from tall to a strip over the first stretch of scrolling, so it stays glued to the top of the
  // text instead of leaving a gap. Written straight onto the frame (never through React), so nothing is redrawn while scrolling.
  useEffect(() => {
    const frame = stage.current
    const scroller = frame?.closest('dialog')
    if (!frame || !scroller) return
    let raf = 0
    const update = () => {
      raf = 0
      // The stage goes from 54% of the screen's height to 112px over this much scrolling, so it stays glued to the top of the text.
      const range = Math.max(120, window.innerHeight * 0.54 - 112)
      const p = Math.min(1, Math.max(0, scroller.scrollTop / range))
      frame.style.setProperty('--p', p.toFixed(3))
      frame.dataset.compact = String(p > 0.85)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  const st = useMemo(() => {
    void version
    return bodyState(data, layer)
  }, [data, layer, version])
  const paint = useMemo(() => bodyPaint(st, layer), [st, layer])
  const weight = latestWeight(data)

  // What is behind the colours is read from what is logged: closing the page lets Home read it again.
  const close = useCallback(() => {
    onClose()
    requestRefresh()
  }, [onClose])

  const choose = useCallback((id: RegionId | null) => bodyUi.select(id), [])
  const scoreOf = st.view.scoreOf
  const noted = (id: RegionId) => activeNotes().some((n) => n.region === id)
  const colorFor = (id: RegionId) => (noted(id) ? NOTE_COLOR : st.view.looks[id].color)

  const n = st.scores.nutrition
  const summary =
    layer === 'nutrition' || layer === 'overview'
      ? n.meals
        ? `Food: ${n.meals} meal${n.meals === 1 ? '' : 's'} over ${n.loggedDays} day${n.loggedDays === 1 ? '' : 's'}, ${n.recognisedMeals} matched to the food table. Amounts are daily averages over the last 7 days, scaled to the ${r0(n.kcalPerDay)} kcal a day you logged (a full day is 2,000), because logs are rarely complete.`
        : 'No meals logged in the last 7 days.'
      : layer === 'activity'
        ? 'Activity: steps and workouts from the last 7 days, scored against 150 weighted minutes a week.'
        : layer === 'recovery'
          ? 'Recovery: your sleep score from the last nights.'
          : 'Notes: injuries and conditions you have told the app about.'

  const sc = selected ? scoreOf(selected) : null

  // What the header strip says once the body is a thumbnail: the picked part and its standing; else, on the overview, how many drivers
  // are worth a look and the first figures; else the layer and what to look at in it.
  const strip = (() => {
    if (selected) return { head: REGION[selected].label, sub: noted(selected) ? 'Health note' : sc === null ? noScore(st, layer) : `${pct(sc)} · ${WORD[statusOf(sc)]}` }
    if (layer === 'overview' && st.drivers.length) {
      const watch = st.drivers.filter((x) => x.tone === 'watch').length
      const lead = [...st.drivers].sort((a, b) => Number(b.tone === 'watch') - Number(a.tone === 'watch')).slice(0, 2)
      return { head: watch ? `${watch} to look at` : 'All going well', sub: lead.map((x) => `${x.title} ${x.value}`).join(' · ') }
    }
    const names = st.view.focus.map((id) => REGION[id].label)
    return { head: LAYERS.find((l) => l.id === layer)?.label ?? 'Body', sub: names.length ? `Worth a look: ${list(names)}` : 'Nothing stands out' }
  })()

  return (
    <HSheet open onClose={close} title="Body" variant="page">
      {/* The frame is always as tall as the body can be and stays put; the stage in it shrinks as the page is scrolled (see body.css). */}
      <div ref={stage} className="body-collapse group/body pointer-events-none sticky top-2 z-20 -mx-1">
        <BodyCanvas
          looks={paint.looks}
          pins={paint.pins}
          selected={selected}
          onPick={choose}
          className="pointer-events-auto rounded-3xl shadow-[0_0_0_1px_var(--ring)]"
          unavailableText="The 3D view is not available on this device. The list below has the same information."
        >
          {selected ? (
            <button
              type="button"
              onClick={() => detail.current?.scrollIntoView?.({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })}
              style={{ '--lv': colorFor(selected) } as CSSProperties}
              className="body-fade-out absolute bottom-2.5 left-1/2 z-10 min-h-11 max-w-[calc(100%-1.5rem)] -translate-x-1/2 truncate rounded-full border-[1.5px] border-[var(--lv)] bg-surface/90 px-4 text-[0.9375rem] font-semibold text-ink backdrop-blur group-data-[compact=true]/body:pointer-events-none"
            >
              {`${REGION[selected].label} · ${noted(selected) ? 'health note' : sc === null ? noScore(st, layer).toLowerCase() : `${pct(sc)} ${WORD[statusOf(sc)].toLowerCase()}`} · details ↓`}
            </button>
          ) : (
            <p className="body-fade-out pointer-events-none absolute inset-x-0 bottom-2.5 m-0 text-center text-xs font-semibold text-muted">Drag sideways to turn · tap a part</p>
          )}
        </BodyCanvas>

        {/*
          Once the body has shrunk to a thumbnail at the left, this is the header beside it: what is being looked at and the figures that
          matter, then Close, as the page's own header has scrolled away. Tapping the text brings the whole body back.
        */}
        <div
          className="body-strip invisible flex items-center gap-1 rounded-3xl bg-surface pl-4 pr-1.5 shadow-[0_0_0_1px_var(--ring)] group-data-[compact=true]/body:pointer-events-auto group-data-[compact=true]/body:visible"
        >
          <button
            type="button"
            onClick={() => stage.current?.closest('dialog')?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })}
            aria-label={`${strip.head}. ${strip.sub}. Show the whole body`}
            className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left"
          >
            <span className="truncate text-base font-semibold leading-tight text-ink">{strip.head}</span>
            <span className="mt-0.5 line-clamp-2 text-[0.8125rem] leading-snug text-ink-2">{strip.sub}</span>
          </button>
          <HIconButton icon="close" label="Close the body page" onClick={close} />
        </div>
      </div>

      <LayerPills className="mt-3" />

      {/* Also the accessible way to use the whole page. */}
      <div
        role="group"
        aria-label="Body parts"
        className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {REGIONS.map((r) => {
          const score = scoreOf(r.id)
          const isNoted = noted(r.id)
          const focus = st.view.focus.includes(r.id) || isNoted
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={selected === r.id}
              aria-label={`${r.label}, ${isNoted ? 'has a health note' : score === null ? noScore(st, layer).toLowerCase() : `${WORD[statusOf(score)]}, ${pct(score)}`}${st.view.focus.includes(r.id) ? ', focus area' : ''}`}
              onClick={() => {
                haptics.select()
                choose(selected === r.id ? null : r.id)
              }}
              style={{ '--lv': colorFor(r.id) } as CSSProperties}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border-2 border-transparent bg-surface px-3.5 text-sm font-medium text-ink shadow-[0_0_0_1px_var(--ring)] aria-pressed:border-[var(--lv)]"
            >
              <i aria-hidden="true" className={`body-chip-dot size-2.5 rounded-full ${focus ? 'focus' : ''}`} />
              <span>{r.label}</span>
            </button>
          )
        })}
      </div>

      {layer === 'overview' && (
        <div className="mt-3">
          <DriverList drivers={st.drivers} onPick={choose} defaultOpen />
        </div>
      )}

      <p className="mt-3 text-[0.9375rem] leading-6 text-ink-2">{summary}</p>

      {/* Scrolled to, the card lands just under the strip the body shrinks to (112px, and the 8px it sits below the top). */}
      <div ref={detail} aria-live="polite" className="scroll-mt-[8.5rem]">
        {selected && <Detail id={selected} st={st} layer={layer} colour={colorFor(selected)} score={sc} noted={noted(selected)} />}
      </div>

      <div className="mt-3 flex flex-col gap-3">
        <GapCard st={st} onAction={(a) => runBodyAction(a, openSheet)} />
        {layer !== 'notes' && <FocusCard st={st} layer={layer} onChoose={choose} />}

        <HCard>
          <HCardHead icon="scale" label="Weight" tone="var(--h-body)" />
          {weight ? (
            <>
              <p className="mt-1.5 flex items-baseline gap-1.5">
                <span className="type-greeting tabular-nums">{Math.round(weight.kg * 10) / 10}</span>
                <span className="text-ink-2">kg</span>
              </p>
              {weight.change !== null && (
                <p className="text-sm text-ink-2">
                  {(() => {
                    const ch = Math.round(weight.change * 10) / 10
                    return `${ch === 0 ? 'No change' : `${ch > 0 ? '+' : '−'}${Math.abs(ch)} kg`} over the last 30 days`
                  })()}
                </p>
              )}
              <Sparkline series={weight.series} label="Weight over the last 30 days" />
              {n.meals > 0 && <Sub>{`A common protein reference for your weight is ${proteinTarget(weight.kg)} g a day (0.8 g per kg).`}</Sub>}
            </>
          ) : (
            <p className="mt-1.5 text-ink-2">No weight yet. Log it from the Weight card on Home, or allow weight in Health Connect.</p>
          )}
        </HCard>
        {app.allowed.size === 0 && <p className="text-sm text-ink-2">Connect Health Connect to also see weights from other apps here.</p>}
      </div>

      <div className="mt-6 flex flex-col gap-2 border-t border-line px-0.5 pb-8 pt-4">
        <Fine>
          Educational only, not medical advice. Colour comes from your logged meals, steps, workouts and sleep, set against standard references. Food values come from a small table matched by meal name, so they are rough. A part showing low means your data is light there, not that anything is wrong. Faint parts have no data behind them yet.
        </Fine>
        <Fine>The 3D model is a male reference body, simplified for phones.</Fine>
        <Fine>
          {'3D anatomy: BodyParts3D © The Database Center for Life Science, '}
          <SrcLink text="CC BY 4.0" href="https://creativecommons.org/licenses/by/4.0/" />
          {', packaged by '}
          <SrcLink text="human-atlas" href="https://github.com/ashemag/human-atlas" />
          {' (MIT), simplified for this app.'}
        </Fine>
      </div>
    </HSheet>
  )
}

function NutrientRow({ n, region, st }: { n: RegionCover['nutrients'][number]; region: RegionId; st: BodyState }) {
  const def = NUTRIENT[n.id]
  const why = def.links.find((l) => l.region === region)?.why ?? ''
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <b className="text-ink">{def.label}</b>
        <span className="text-sm text-ink-2">{`${fmtAmount(n.perDay, def.unit)} of ${fmtAmount(n.fair, def.unit)} · ${pct(n.share)}`}</span>
      </div>
      <div className="mt-1.5">
        <HMeter label={`${def.label}, ${pct(n.share)} of what is called for`} fraction={Math.max(0.03, n.share)} tone={STATUS_COLOR[levelOf(n.share)]} />
      </div>
      <Sub>{why}</Sub>
      {n.top.length > 0 ? (
        <Sub>{`Mostly from ${list(n.top.map((t) => lower(t.food)))}`}</Sub>
      ) : (
        st.scores.nutrition.meals > 0 && (
          <Sub>{`Nothing logged gave much ${lower(def.label)}. ${list(topSources(n.id).map((f) => lower(f.label)))} are good sources.`}</Sub>
        )
      )}
      <SrcLink text={def.source.name} href={def.source.url} />
    </div>
  )
}

/** Meals are logged, but on too few days for Food to score the body: what they show is an early estimate, not "no data". */
const earlyFood = (st: BodyState) => st.a.domains.food.level < 2 && st.scores.nutrition.meals > 0
/** What to say for a part with no score: not enough logged days yet when there are meals, else no data. */
const noScore = (st: BodyState, layer: string) => (earlyFood(st) && (layer === 'nutrition' || layer === 'overview') ? 'Not scored yet' : 'No data yet')
const daysLeft = (st: BodyState) => Math.max(1, FOOD_DAYS_NEEDED - st.scores.nutrition.loggedDays)

function Detail({ id, st, layer, colour, score, noted }: { id: RegionId; st: BodyState; layer: string; colour: string; score: number | null; noted: boolean }) {
  const { data } = useHealth()
  const r = REGION[id]
  const all = layer === 'overview'
  const tag = aiTags.get(id)
  const notes = activeNotes().filter((x) => x.region === id)
  const c = st.scores.nutrition.regions[id]
  const why = activityReasons(currentWeek(), id)
  const sleep = data?.insights?.sleep?.score
  return (
    <div className="mt-3 rounded-3xl bg-surface p-4 shadow-[0_0_0_1.5px_var(--lv)]" style={{ '--lv': colour } as CSSProperties}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">{r.label}</h2>
          <Sub>{r.blurb}</Sub>
        </div>
        <div className="shrink-0 text-right">
          <b className="block text-2xl font-extrabold tabular-nums" style={{ color: colour }}>
            {score === null ? '–' : pct(score)}
          </b>
          <span className="text-xs font-semibold text-ink-2">{noted ? 'Health note' : score === null ? noScore(st, layer) : WORD[statusOf(score)]}</span>
        </div>
      </div>

      {all && tag && (
        <Block title="From today's AI summary">
          <Sub>{tag.note}</Sub>
          {tag.tip && <Sub>{`Try: ${tag.tip}`}</Sub>}
        </Block>
      )}
      {(all || layer === 'notes') &&
        (notes.length > 0 ? (
          <Block title="Your health notes">
            {notes.map((x) => (
              <Sub key={x.id}>{`${x.title}${x.date ? ` · since ${new Date(x.date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}${x.status === 'resolved' ? ' · resolved' : ''}${x.notes ? ` · ${x.notes}` : ''}`}</Sub>
            ))}
          </Block>
        ) : (
          layer === 'notes' && <Sub>No injury or condition noted for this part. Add one in the chat and it will show here.</Sub>
        ))}
      {(all || layer === 'nutrition') &&
        (!c.nutrients.length ? (
          layer === 'nutrition' && <Sub>None of the nutrients tracked here maps to this part, so it is not scored. It stays neutral.</Sub>
        ) : !st.scores.nutrition.meals ? (
          <Sub>Log a meal and this part will light up.</Sub>
        ) : (
          <Block title="From your meals">
            {score === null && earlyFood(st) && (
              <Sub>{`Early estimate from ${st.scores.nutrition.meals} ${st.scores.nutrition.meals === 1 ? 'meal' : 'meals'} on ${st.scores.nutrition.loggedDays} ${st.scores.nutrition.loggedDays === 1 ? 'day' : 'days'}. The amounts are real, but a score for this part needs meals on ${FOOD_DAYS_NEEDED} different days (${daysLeft(st)} more to go).`}</Sub>
            )}
            <div className="flex flex-col gap-4">
              {[...c.nutrients]
                .sort((a, b) => a.share - b.share)
                .map((x) => (
                  <NutrientRow key={x.id} n={x} region={id} st={st} />
                ))}
            </div>
          </Block>
        ))}
      {(all || layer === 'activity') &&
        (why.length > 0 ? (
          <Block title="From your activity this week">
            {why.map((t) => (
              <Sub key={t}>{t}</Sub>
            ))}
          </Block>
        ) : (
          layer === 'activity' && (
            <Sub>{st.a.connected ? 'Nothing this week loads this part, or activity is not allowed yet.' : 'Connect Health Connect to see which parts your steps and workouts used.'}</Sub>
          )
        ))}
      {(all || layer === 'recovery') &&
        (st.scores.by.recovery[id] !== undefined && sleep !== undefined ? (
          <Block title="From your sleep">
            <Sub>{`Sleep score ${sleep} out of 100. Good sleep gives this part the time it needs to recover.`}</Sub>
          </Block>
        ) : (
          layer === 'recovery' && <Sub>Sleep does not tell us about this part.</Sub>
        ))}
      <p className="mt-2.5 text-sm text-ink-2">Describes what the data is generally linked to. It does not say anything about your health.</p>
    </div>
  )
}

function GapCard({ st, onAction }: { st: BodyState; onAction: (a: ActionId) => void }) {
  const missing = Object.values(st.a.domains).filter((x) => x.level < 2)
  if (!st.a.connected && st.a.next) missing.unshift(st.a.next)
  const seen = new Set<string>()
  const rows = missing.filter((x) => (seen.has(x.action + x.label) ? false : (seen.add(x.action + x.label), true)))
  return (
    <HCard>
      <HCardHead icon="brain" label="What would help" tone="var(--h-body)" />
      {!rows.length ? (
        <>
          <p className="mt-1.5 font-semibold text-ink">Everything is covered</p>
          <Sub>There is enough data behind every part. Keep logging to keep it current.</Sub>
        </>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {rows.map((dom) => (
            <li key={dom.action + dom.label}>
              <button
                type="button"
                onClick={() => {
                  haptics.tap()
                  onAction(dom.action)
                }}
                style={{ borderColor: STATUS_COLOR.none }}
                className="block min-h-11 w-full rounded-2xl border-l-4 bg-surface-2 p-3 text-left active:opacity-80"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <b className="text-ink">{dom.actionLabel}</b>
                  {dom.regions.length > 0 && <span className="text-sm text-ink-2">{`${dom.regions.length} parts`}</span>}
                </span>
                <span className="mt-1 block text-sm text-ink-2">{dom.why}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </HCard>
  )
}

function FocusCard({ st, layer, onChoose }: { st: BodyState; layer: string; onChoose: (id: RegionId) => void }) {
  const meals = st.scores.nutrition.meals
  const { focus, scoreOf, looks } = st.view
  const scored = Object.keys(looks).some((k) => scoreOf(k as RegionId) !== null)
  let body: ReactNode
  if (layer === 'nutrition' && !meals) {
    body = <Sub>No meals logged in the last 7 days yet. Add food to see which parts of the body your meals support.</Sub>
  } else if (!focus.length) {
    body = (
      <>
        <p className="mt-1.5 font-semibold text-ink">{scored ? 'Nothing stands out' : 'Nothing to show yet'}</p>
        <Sub>
          {scored
            ? 'Every scored part is at 60% or more of what the data calls for.'
            : earlyFood(st) && (layer === 'nutrition' || layer === 'overview')
              ? `Your meals so far cover ${st.scores.nutrition.loggedDays} ${st.scores.nutrition.loggedDays === 1 ? 'day' : 'days'}. Log meals on ${daysLeft(st)} more ${daysLeft(st) === 1 ? 'day' : 'days'} to see which parts they support.`
              : 'No part has enough data for a score yet.'}
        </Sub>
      </>
    )
  } else {
    body = (
      <ul className="mt-2 flex flex-col gap-2">
        {focus.map((id) => {
          const s = scoreOf(id) ?? 0
          const lows = [...st.scores.nutrition.regions[id].nutrients].sort((a, b) => a.share - b.share).filter((x) => x.share < 0.6).slice(0, 2)
          const tip =
            layer === 'activity'
              ? 'Only a little of this part was used this week.'
              : layer === 'recovery'
                ? 'Your last nights were short for this part to recover.'
                : lows.length
                  ? `Low on ${list(lows.map((x) => lower(NUTRIENT[x.id].label)))}. Try ${list([...new Set(lows.flatMap((x) => topSources(x.id, 2).map((f) => lower(f.label))))].slice(0, 4))}.`
                  : 'Scores below 60%.'
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => {
                  haptics.select()
                  onChoose(id)
                }}
                style={{ borderColor: STATUS_COLOR.low }}
                className="block min-h-11 w-full rounded-2xl border-l-4 bg-surface-2 p-3 text-left active:opacity-80"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <b className="text-ink">{REGION[id].label}</b>
                  <span className="text-sm tabular-nums text-ink-2">{pct(s)}</span>
                </span>
                <span className="mt-1 block text-sm text-ink-2">{tip}</span>
              </button>
            </li>
          )
        })}
      </ul>
    )
  }
  return (
    <HCard>
      <HCardHead icon="brain" label="Focus areas" tone="var(--h-body)" />
      {body}
    </HCard>
  )
}
