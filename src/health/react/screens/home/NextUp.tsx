import { Fragment, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { useToday } from '../../../../data/useToday'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { askPermission, prefs, remindersAvailable, savePrefs, syncReminders } from '../../../core/reminders'
import { HABITS, answersOn, setAnswer } from '../../../data/checkin'
import { dayPlan, planProgress } from '../../../data/dayPlan'
import type { PlanItem } from '../../../data/dayPlan'
import type { AppData } from '../../../data/health'
import { logIntake } from '../../../data/records'
import { WATER_STEP, addWater } from '../../../data/water'
import { HealthIcon } from '../../../ui/HealthIcon'
import { bodyState } from '../../body/bodyState'
import { useHealth } from '../../HealthProvider'
import { useHealthUi } from '../../HealthUi'
import { HButton, HMeter, HSegmented } from '../../ui'
import { useMinute } from '../more/placesInit'
import './nextUp.css'

const clockOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The dot on the line for each state: now is the app's dark button, done is green, missed is amber, and what is still to come is quiet. */
const DOT: Record<PlanItem['state'], string> = {
  now: 'bg-btn text-btn-ink',
  done: 'bg-[color-mix(in_srgb,var(--pin-good)_16%,transparent)] text-[var(--pin-good)]',
  missed: 'bg-[color-mix(in_srgb,var(--pin-watch)_16%,transparent)] text-[var(--pin-watch)]',
  later: 'bg-surface-2 text-ink-2',
}
const STATE_WORD: Record<PlanItem['state'], string> = { now: 'Now', done: 'Done', missed: 'Missed', later: 'Later' }

/** How long a thing that has just been done stays on the line (turned green) before it closes up. */
const LINGER_MS = 1000

type Phase = 'in' | 'out'
interface Row {
  item: PlanItem
  phase?: Phase
  /** For a row on its way out: how it looked before it was done, so it does not change size as it turns green. */
  was?: PlanItem
}

/**
 * The line's rows with the animation each is in. A row that is no longer to do (it was done, or skipped) is kept a moment longer, in its
 * done colours, and then closes up and the rest slide into its place. A row that has newly appeared opens out. Nothing animates on first show.
 */
function useRows(open: PlanItem[], done: PlanItem[]): Row[] {
  const [stamp, force] = useReducer((n: number) => n + 1, 0)
  const last = useRef<{ sig: string; list: PlanItem[] } | null>(null)
  const hold = useRef(new Map<string, { item: PlanItem; was: PlanItem; index: number; until: number }>())
  const fresh = useRef(new Set<string>())
  const sig = open.map((i) => i.id).join('|')

  if (!last.current) last.current = { sig, list: open }
  else if (last.current.sig !== sig) {
    const ids = new Set(open.map((i) => i.id))
    const before = new Set(last.current.list.map((i) => i.id))
    fresh.current = new Set(open.filter((i) => !before.has(i.id)).map((i) => i.id))
    if (!reducedMotion()) {
      last.current.list.forEach((p, index) => {
        if (!ids.has(p.id) && !hold.current.has(p.id)) hold.current.set(p.id, { item: done.find((d) => d.id === p.id) ?? p, was: p, index, until: Date.now() + LINGER_MS })
      })
    }
    for (const id of ids) hold.current.delete(id)
    last.current = { sig, list: open }
  }

  // Let go of the ones that have had their moment.
  useEffect(() => {
    if (!hold.current.size) return
    const next = Math.min(...[...hold.current.values()].map((h) => h.until))
    const t = window.setTimeout(() => {
      const n = Date.now()
      for (const [id, h] of hold.current) if (h.until <= n) hold.current.delete(id)
      force()
    }, Math.max(0, next - Date.now()) + 20)
    return () => window.clearTimeout(t)
  }, [sig, stamp])

  const rows: Row[] = open.map((item) => ({ item, phase: fresh.current.has(item.id) ? 'in' : undefined }))
  const going = [...hold.current.entries()].sort((a, b) => a[1].index - b[1].index)
  for (const [, h] of going) rows.splice(Math.min(h.index, rows.length), 0, { item: h.item, phase: 'out', was: h.was })
  return rows
}

/**
 * One entry on the line: its time on the left, its dot on the line in the middle (a line runs down from it to the next entry), and what
 * it is and what can be done about it on the right. No box round it: the line is what holds the day together.
 */
function Entry({
  time,
  dot,
  icon,
  last,
  compact,
  phase,
  tick,
  children,
}: {
  time: string
  dot: PlanItem['state'] | 'marker'
  icon: PlanItem['icon']
  last?: boolean
  compact?: boolean
  phase?: Phase
  tick?: boolean
  children: ReactNode
}) {
  return (
    <li className="plan-row" data-phase={phase}>
      <div className="plan-clip">
        <div className="grid grid-cols-[3.25rem_2.25rem_minmax(0,1fr)] gap-x-2">
          <span className={`pt-2.5 text-right text-xs tabular-nums ${dot === 'now' ? 'font-bold text-ink' : 'text-ink-2'}`}>{time}</span>
          <div className="relative flex justify-center">
            <span
              aria-hidden="true"
              className={`relative z-10 flex shrink-0 items-center justify-center rounded-full transition-colors duration-300 motion-reduce:transition-none ${compact ? 'size-7 self-start mt-1.5' : 'size-9'} ${dot === 'marker' ? 'bg-ink/10 text-ink' : DOT[dot]} ${tick ? 'plan-tick' : ''}`}
            >
              <HealthIcon name={dot === 'done' ? 'check' : icon} size={compact ? 14 : 18} />
            </span>
            {!last && <span aria-hidden="true" className="absolute bottom-[-0.25rem] top-8 w-0.5 rounded-full bg-line" />}
          </div>
          <div className={`min-w-0 ${last ? '' : compact ? 'pb-3' : 'pb-5'}`}>{children}</div>
        </div>
      </div>
    </li>
  )
}

/** Buttons that unfold under the words of what has just become due, rather than being there suddenly. */
function Reveal({ children }: { children: ReactNode }) {
  return (
    <div className="plan-reveal">
      <div className="-m-1 p-1">{children}</div>
    </div>
  )
}

/** A number in a line of words that counts up to its new value ("1,500 of 2,000 ml" to "1,750 of 2,000 ml") instead of switching. */
const NUMBER = /\d[\d,]*/g
function Tween({ text }: { text: string }) {
  const [shown, setShown] = useState(text)
  const prev = useRef(text)
  useEffect(() => {
    const from = prev.current
    prev.current = text
    if (from === text) return
    const shape = (s: string) => s.replace(NUMBER, '#')
    if (shape(from) !== shape(text) || reducedMotion()) {
      setShown(text)
      return
    }
    const num = (s: string) => (s.match(NUMBER) ?? []).map((n) => Number(n.replace(/,/g, '')))
    const a = num(from)
    const b = num(text)
    const t0 = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 600)
      const e = 1 - Math.pow(1 - k, 3)
      let n = 0
      setShown(
        k >= 1
          ? text
          : text.replace(NUMBER, () => {
              const v = Math.round(a[n] + (b[n] - a[n]) * e)
              n++
              return v.toLocaleString()
            }),
      )
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [text])
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{shown}</span>
    </>
  )
}

/** Add a glass: the button sinks as it is pressed, and "+250 ml" lifts off it, so the tap is seen to have counted. */
function WaterAction({ onAdd }: { onAdd: () => void }) {
  const [n, setN] = useState(0)
  return (
    <div className="relative mt-2.5 inline-block">
      <HButton
        className="plan-press"
        onClick={() => {
          setN((x) => x + 1)
          onAdd()
        }}
      >{`Add ${WATER_STEP} ml`}</HButton>
      {n > 0 && (
        <span key={n} aria-hidden="true" className="plan-float rounded-full bg-[var(--pin-good)] px-2.5 py-1 text-xs font-bold tabular-nums text-white">
          {`+${WATER_STEP} ml`}
        </span>
      )}
    </div>
  )
}

/** The three check-in questions, in the line: answered in place, each saved the moment it is answered. */
function CheckinInline({ onAnswered }: { onAnswered: () => void }) {
  const today = useToday()
  const have = answersOn(today)
  return (
    <ul className="mt-2.5 grid gap-2.5">
      {HABITS.map((h) => {
        const cur = have[h.key]
        return (
          <li key={h.key} className="flex items-center justify-between gap-3">
            <span className="min-w-0 text-sm text-ink">{h.ask}</span>
            <div className="w-32 shrink-0">
              <HSegmented<'yes' | 'no' | ''>
                label={h.ask}
                options={[['yes', 'Yes'], ['no', 'No']]}
                value={cur === undefined ? '' : cur ? 'yes' : 'no'}
                onChange={(v) => {
                  if (v === '') return
                  setAnswer(today, h.key, v === 'yes')
                  requestRefresh()
                  onAnswered()
                }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The third page of Home, "Next": today as a line of what to do, laid out by the person's usual day (when they usually eat, walk, and go to
 * bed). What is done folds into one line. What is due now is opened out with what can be done about it right there: take a photo of the meal
 * or type it, add a glass of water, mark a dose, answer the check-in. What is still to come waits below, in time order, and what was missed
 * is marked and can still be done. No boxes: the line holds it together. The timed nudges that go with it are switched on from the top.
 *
 * Every change answers a tap and moves: the water counts up and the bar fills, a thing that is done turns green and closes up while the rest
 * slide into its place, the next one opens out, and the done count bumps.
 */
export function NextUp({ data }: { data: AppData }) {
  const { version } = useHealth()
  const { openSheet, setTab } = useHealthUi()
  const now = useMinute()
  const [tick, bump] = useReducer((n: number) => n + 1, 0)
  const [doneOpen, setDoneOpen] = useState(false)
  const [askEarly, setAskEarly] = useState(false)

  // What food is short of, as a line for the next meal ("Low omega-3 lately. Try salmon, walnuts or chia").
  const tip = useMemo(() => {
    void version
    const food = bodyState(data, 'overview').drivers.find((x) => x.id === 'food' && x.tone === 'watch' && x.tip)
    return food ? `${food.value[0].toUpperCase()}${food.value.slice(1)} lately. ${food.tip}` : undefined
  }, [data, version])
  const items = useMemo(() => {
    void version
    void tick // something was logged here: work the day out again
    return dayPlan(data, now, tip)
  }, [data, now, version, tick, tip])

  const { done: doneCount, total } = planProgress(items)
  const done = items.filter((i) => i.state === 'done')
  const open = items.filter((i) => i.state !== 'done')
  const rows = useRows(open, done)
  const firstLater = open.findIndex((i) => i.state === 'later')
  const firstLaterId = open[firstLater]?.id
  const anyNow = open.some((i) => i.state === 'now')
  const changed = () => {
    requestRefresh()
    bump()
  }

  // A count that has gone up bumps, and the phone gives a firm tap for something finished.
  const prevDone = useRef(doneCount)
  const up = doneCount > prevDone.current
  useEffect(() => {
    if (doneCount > prevDone.current) haptics.success()
    prevDone.current = doneCount
  }, [doneCount])

  const nudges = remindersAvailable() ? prefs().coach : null
  const turnOnNudges = async () => {
    haptics.tap()
    if (!(await askPermission())) {
      toast('Allow notifications for this app in Android settings first.')
      return
    }
    savePrefs({ ...prefs(), coach: true, meals: false })
    void syncReminders(data)
    toast('Nudges are on. They come at your usual times.')
    bump()
  }

  const actions = (i: PlanItem): ReactNode => {
    const photo = (
      <HButton onClick={() => openSheet('chat', { start: 'meal' })} className="plan-press flex items-center gap-2">
        <HealthIcon name="camera" size={18} />
        Take a photo
      </HButton>
    )
    switch (i.kind) {
      case 'meal':
        return (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {photo}
            <HButton tone="soft" className="plan-press" onClick={() => openSheet('food', { mode: 'search' })}>
              Type or search
            </HButton>
          </div>
        )
      case 'water':
        return (
          <WaterAction
            onAdd={() => {
              addWater(new Date(now), WATER_STEP)
              changed()
            }}
          />
        )
      case 'walk':
        return (
          <div className="mt-2.5">
            <HButton tone="soft" className="plan-press" onClick={() => setTab('activity')}>
              See activity
            </HButton>
          </div>
        )
      case 'dose':
        return (
          <div className="mt-2.5 flex gap-2">
            <HButton
              className="plan-press"
              onClick={() => {
                logIntake(i.dose!.medId, i.dose!.at, 'taken')
                changed()
              }}
            >
              Taken
            </HButton>
            <HButton
              tone="soft"
              className="plan-press"
              onClick={() => {
                logIntake(i.dose!.medId, i.dose!.at, 'skipped')
                changed()
              }}
            >
              Skip
            </HButton>
          </div>
        )
      case 'breathe':
        return (
          <div className="mt-2.5">
            <HButton className="plan-press" onClick={() => openSheet('breathing')}>
              Start
            </HButton>
          </div>
        )
      case 'bed':
        return (
          <div className="mt-2.5 flex gap-2">
            <HButton tone="soft" className="plan-press" onClick={() => openSheet('breathing')}>
              Breathe first
            </HButton>
          </div>
        )
      case 'checkin':
        return i.state === 'later' && !askEarly ? (
          <div className="mt-2.5">
            <HButton tone="soft" className="plan-press" onClick={() => setAskEarly(true)}>
              Answer now
            </HButton>
          </div>
        ) : (
          <CheckinInline onAnswered={changed} />
        )
    }
  }

  return (
    <section aria-label="What to do next" className="pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">Today’s plan</h2>
        <span className="text-sm text-ink-2">
          <span key={doneCount} className={`tabular-nums ${up ? 'plan-bump' : 'inline-block'}`}>
            {doneCount}
          </span>
          {` of ${total} done`}
        </span>
      </div>
      <div className="plan-meter mt-2">
        <HMeter label={`${doneCount} of ${total} things done today`} fraction={total ? doneCount / total : 0} tone="var(--pin-good)" />
      </div>

      {nudges === false && (
        <div className="mt-3 flex items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-ink-2">Get a nudge at your usual times to eat, drink water and walk.</p>
          <HButton tone="soft" onClick={() => void turnOnNudges()}>
            Turn on
          </HButton>
        </div>
      )}
      {nudges === true && <p className="mt-2 text-xs text-ink-2">Nudges are on, at your usual times. Change them in More.</p>}

      {done.length > 0 && (
        <div className="mt-4">
          <button
            type="button"
            aria-expanded={doneOpen}
            onClick={() => {
              haptics.select()
              setDoneOpen((o) => !o)
            }}
            className="plan-press flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 text-left active:opacity-80"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
              <span aria-hidden="true" className="text-[var(--pin-good)]">
                <HealthIcon name="check" size={16} />
              </span>
              <span key={done.length} className={up ? 'plan-bump' : undefined}>
                {`${done.length} done today`}
              </span>
            </span>
            <HealthIcon name="chevron" size={16} className={`text-ink-2 transition-transform duration-300 motion-reduce:transition-none ${doneOpen ? 'rotate-90' : ''}`} />
          </button>
          <div className="plan-fold" data-open={doneOpen} inert={!doneOpen}>
            <div>
              <ol aria-label="Done today" className="mt-3">
                {done.map((i, k) => (
                  <Entry key={i.id} time={clockOf(i.at)} dot="done" icon={i.icon} compact last={k === done.length - 1}>
                    <p className="text-sm font-semibold text-ink">{i.title}</p>
                    <p className="text-xs text-ink-2">{i.detail}</p>
                  </Entry>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}

      <ol aria-label="Still to do" className="mt-5">
        {rows.map(({ item: i, phase, was }, k) => {
          const leaving = phase === 'out'
          // A row on its way out keeps the size it had; only its dot turns green.
          const look = was ?? i
          const current = look.state === 'now' || look.state === 'missed'
          return (
            <Fragment key={i.id}>
              {/* Where the day has got to, when nothing is due this minute: between what has gone by and what is still to come. */}
              {!anyNow && !leaving && i.id === firstLaterId && (
                <Entry time="Now" dot="marker" icon="timer" compact>
                  <p className="pt-2 text-sm font-semibold text-ink">{`${clockOf(now)}. Nothing is due right now.`}</p>
                </Entry>
              )}
              <Entry
                time={look.state === 'now' ? 'Now' : clockOf(i.at)}
                dot={i.state}
                icon={i.icon}
                compact={!current}
                phase={phase}
                tick={leaving}
                last={k === rows.length - 1 && !(!anyNow && firstLater === -1)}
              >
                <span className="sr-only">{`${STATE_WORD[i.state]}. `}</span>
                <p className={`flex flex-wrap items-center gap-x-2 ${current ? 'pt-1.5 text-base font-semibold text-ink' : 'pt-2 text-sm font-semibold text-ink'}`}>
                  {i.title}
                  {i.state === 'missed' && <span className="text-xs font-semibold text-[var(--pin-watch)]">{`Missed, ${clockOf(i.at)}`}</span>}
                </p>
                <p className={`${current ? 'mt-0.5 text-sm text-ink-2' : 'text-xs text-ink-2'}`}>
                  {i.kind === 'water' && !leaving ? <Tween text={i.detail} /> : i.detail}
                </p>
                {!leaving && (current || i.kind === 'checkin') && <Reveal key={i.state}>{actions(i)}</Reveal>}
              </Entry>
            </Fragment>
          )
        })}
        {/* The day ahead is done: say so at the foot of the line, not with a gap. */}
        {open.length === 0 && (
          <Entry time="Now" dot="marker" icon="check" compact last phase={rows.length ? 'in' : undefined}>
            <p className="pt-2 text-sm font-semibold text-ink">Everything is done for today. Nicely done.</p>
          </Entry>
        )}
        {open.length > 0 && !anyNow && firstLater === -1 && (
          <Entry time="Now" dot="marker" icon="timer" compact last>
            <p className="pt-2 text-sm font-semibold text-ink">{`${clockOf(now)}. Nothing else is due today.`}</p>
          </Entry>
        )}
      </ol>
    </section>
  )
}
