import { Fragment, useEffect, useId, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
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
import { setSlotDone } from '../../../data/slots'
import { WATER_STEP, addWater, waterOn } from '../../../data/water'
import { HealthIcon } from '../../../ui/HealthIcon'
import { bodyState } from '../../body/bodyState'
import { useHealth } from '../../HealthProvider'
import { useHealthUi } from '../../HealthUi'
import { BranchGroup, BranchList, BranchRow, BranchTree } from '../../kit/BranchTree'
import { RaysBackdrop } from '../../kit/RaysBackdrop'
import { SpringCheck } from '../../kit/SpringCheck'
import { HButton, HMeter, HSegmented } from '../../ui'
import { AddBar, SCENE_KINDS, Scene } from './NextCards'
import { useMinute } from '../more/placesInit'
import './nextUp.css'

const clockOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Each kind of thing has its own colour, as it does elsewhere in the app: food amber, water blue, walking green, medicine red, sleep indigo, the check-in teal, breathing purple. */
const HUE: Record<PlanItem['kind'], string> = {
  meal: 'var(--h-nutrition)',
  water: 'var(--h-water)',
  walk: 'var(--h-activity)',
  dose: 'var(--h-heart)',
  checkin: 'var(--h-body)',
  bed: 'var(--h-sleep)',
  breathe: 'var(--h-stress)',
  gym: 'var(--h-stress)',
  office: 'var(--h-sleep)',
  commute: 'var(--h-activity)',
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
 * One entry on the tree: a small icon and its name on the first line with its time at the right, then what it is and what can be done about
 * it. The branch to it comes from the trunk; it is drawn over (green when done, amber when missed, dark when it is due now) for the ones
 * that matter. No box round it: the tree is what holds the day together.
 */
function Entry({
  id,
  focus,
  time,
  state,
  kind,
  icon,
  title,
  note,
  last,
  compact,
  phase,
  tick,
  children,
}: {
  /** The plan item it is, so the page can tell which one is in the middle of the screen. */
  id?: string
  /** It is in the middle of the screen: its line is lit. */
  focus?: boolean
  time: string
  state: PlanItem['state'] | 'marker'
  /** What it is, for its colour. A marker has none. */
  kind?: PlanItem['kind']
  icon: PlanItem['icon']
  title: ReactNode
  /** The word a screen reader hears before the title ("Now", "Done"...). */
  note?: string
  last?: boolean
  compact?: boolean
  phase?: Phase
  tick?: boolean
  children?: ReactNode
}) {
  const live = state === 'now' || state === 'missed' || state === 'done'
  const tone = state === 'done' ? 'good' : state === 'missed' ? 'watch' : undefined
  return (
    <li className="plan-row" data-phase={phase} data-plan-id={id}>
      <div className="plan-clip">
        <BranchRow live={live} focus={focus} last={last} tone={tone} hue={state === 'done' ? 'var(--pin-good)' : state === 'missed' ? 'var(--pin-watch)' : kind ? HUE[kind] : undefined}>
          <div className="bt-line">
            <span aria-hidden="true" className={`bt-icon ${tick ? 'plan-tick' : ''}`}>
              <HealthIcon name={state === 'done' ? 'check' : icon} size={state === 'now' || state === 'missed' ? 20 : 18} />
            </span>
            {note && <span className="sr-only">{note}</span>}
            <span className={`min-w-0 flex-1 text-ink ${compact ? 'text-base font-medium' : 'text-[1.125rem] font-semibold leading-snug'}`}>{title}</span>
            <span className={`shrink-0 text-[0.8125rem] tabular-nums ${state === 'now' ? 'font-bold text-ink' : ''}`}>{time}</span>
          </div>
          {children}
        </BranchRow>
      </div>
    </li>
  )
}

/** Buttons that unfold under the words of what has just become due, rather than being there suddenly. */
function Reveal({ children }: { children: ReactNode }) {
  return (
    <div className="plan-reveal">
      <div className="-m-1 p-1 pl-[46px]">{children}</div>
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
  const [todoOpen, setTodoOpen] = useState(true)
  const groupId = useId()
  const [askEarly, setAskEarly] = useState(false)
  const root = useRef<HTMLElement>(null)
  // The line in the middle of the screen as the page is scrolled: its trunk and branch are lit in its own colour and its picture is on show.
  const [focusId, setFocusId] = useState<string | null>(null)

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
  const rowSig = rows.map((r) => r.item.id).join('|')
  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setFocusId((e.target as HTMLElement).dataset.planId ?? null)
      },
      { rootMargin: '-47% 0px -47% 0px' },
    )
    el.querySelectorAll('[data-plan-id]').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [rowSig, doneOpen, todoOpen])
  // The first thing still to do of each kind with a picture shows it (three glasses of water do not need three bottles).
  const sceneIds = new Set<string>()
  for (const k of SCENE_KINDS) {
    const first = open.find((x) => x.kind === k)
    if (first) sceneIds.add(first.id)
  }
  // Today's water, read again whenever something here is logged (`tick`) or the plan is worked out again.
  void tick
  const ml = waterOn(new Date(now))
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

  // The last thing of the day done: light comes down from the top for a few seconds, then fades. Only when it happens here, not on every visit.
  const allDone = total > 0 && open.length === 0
  const wasAllDone = useRef(allDone)
  const [rays, setRays] = useState<'off' | 'on' | 'fading'>('off')
  useEffect(() => {
    const before = wasAllDone.current
    const finished = allDone && !before
    wasAllDone.current = allDone
    if (!finished) {
      // Something was added or undone after the day was complete: the light goes.
      if (before && !allDone) setRays('off')
      return
    }
    setRays('on')
    const fade = window.setTimeout(() => setRays('fading'), 6000)
    const gone = window.setTimeout(() => setRays('off'), 7500)
    return () => {
      window.clearTimeout(fade)
      window.clearTimeout(gone)
    }
  }, [allDone])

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
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
            {/* Ticking it logs the dose; the row then stays a moment so the tick and the strike-through are seen before it closes up. */}
            <SpringCheck
              label="Mark as taken"
              boxSize={24}
              boxRadius={8}
              fontSize={15}
              color="var(--ink)"
              fillColor="var(--pin-good)"
              checkColor="#fff"
              onChange={(c) => {
                if (!c) return
                haptics.success()
                logIntake(i.dose!.medId, i.dose!.at, 'taken')
                changed()
              }}
            />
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
      case 'gym':
        return (
          <div className="mt-2.5">
            <HButton
              className="plan-press"
              onClick={() => {
                haptics.success()
                setSlotDone(i.slot!, new Date(now), true)
                changed()
              }}
            >
              Mark done
            </HButton>
          </div>
        )
      case 'office':
      case 'commute':
        return null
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
    <section ref={root} aria-label="What to do next" className="relative isolate pt-4">
      {rays !== 'off' && (
        <div className={`absolute -inset-x-5 -top-6 -z-10 h-80 transition-opacity duration-[1400ms] ${rays === 'on' ? 'opacity-100' : 'opacity-0'}`}>
          <RaysBackdrop color="#1f9d62" darkColor="#3ec486" strength={1} className="size-full" />
        </div>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[1.375rem] font-medium leading-tight text-ink">Today’s plan</h2>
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

      <AddBar data={data} onChange={changed} />

      <div className="mt-4">
        <BranchTree label="Today’s plan, in order">
          {done.length > 0 && (
            <BranchGroup
              id={`${groupId}-done`}
              label="Done today"
              count={done.length}
              open={doneOpen}
              onToggle={() => {
                haptics.select()
                setDoneOpen((o) => !o)
              }}
            >
              <BranchList label="Done today">
                {done.map((i, k) => (
                  <Entry key={i.id} id={i.id} focus={focusId === i.id} time={clockOf(i.at)} state="done" kind={i.kind} icon={i.icon} compact last={k === done.length - 1} title={i.title}>
                    <p className="-mt-0.5 pl-[42px] text-[0.9375rem] leading-snug text-ink-2">{i.detail}</p>
                  </Entry>
                ))}
              </BranchList>
            </BranchGroup>
          )}

          <BranchGroup
            id={`${groupId}-todo`}
            label="Still to do"
            count={open.length}
            open={todoOpen}
            live={anyNow || open.some((i) => i.state === 'missed')}
            onToggle={() => {
              haptics.select()
              setTodoOpen((o) => !o)
            }}
          >
            <BranchList label="Still to do">
              {rows.map(({ item: i, phase, was }, k) => {
                const leaving = phase === 'out'
                // A row on its way out keeps the size it had; only its branch and icon turn green.
                const look = was ?? i
                const current = look.state === 'now' || look.state === 'missed'
                return (
                  <Fragment key={i.id}>
                    {/* Where the day has got to, when nothing is due this minute: between what has gone by and what is still to come. */}
                    {!anyNow && !leaving && i.id === firstLaterId && (
                      <Entry time="Now" state="marker" icon="timer" compact title={`${clockOf(now)}. Nothing is due right now.`} />
                    )}
                    <Entry
                      id={i.id}
                      focus={focusId === i.id && !leaving}
                      time={look.state === 'now' ? 'Now' : clockOf(i.at)}
                      state={i.state}
                      kind={i.kind}
                      icon={i.icon}
                      compact={!current}
                      phase={phase}
                      tick={leaving}
                      note={`${STATE_WORD[i.state]}. `}
                      last={k === rows.length - 1 && !(!anyNow && firstLater === -1)}
                      title={
                        <>
                          {i.title}
                          {i.state === 'missed' && <span className="ml-2 text-xs font-semibold text-[var(--pin-watch)]">{`Missed, ${clockOf(i.at)}`}</span>}
                        </>
                      }
                    >
                      <p className="-mt-0.5 pl-[42px] text-[0.9375rem] leading-snug text-ink-2">{i.kind === 'water' && !leaving ? <Tween text={i.detail} /> : i.detail}</p>
                      {/* A dose just ticked keeps its check on show while the row lingers, so the spring finishes. */}
                      {!leaving && sceneIds.has(i.id) ? (
                        <Scene
                          item={i}
                          items={items}
                          now={now}
                          data={data}
                          ml={ml}
                          onChange={changed}
                          onWaterAdd={() => {
                            addWater(new Date(now), WATER_STEP)
                            changed()
                          }}
                          onWaterRemove={() => {
                            haptics.select()
                            addWater(new Date(now), -WATER_STEP)
                            changed()
                          }}
                        />
                      ) : (
                        (!leaving || look.kind === 'dose') && (current || i.kind === 'checkin') && <Reveal key={look.state}>{actions(look)}</Reveal>
                      )}
                    </Entry>
                  </Fragment>
                )
              })}
              {/* The day ahead is done: say so at the foot of the tree, not with a gap. */}
              {open.length === 0 && <Entry time="Now" state="marker" icon="check" compact last phase={rows.length ? 'in' : undefined} title="Everything is done for today. Nicely done." />}
              {open.length > 0 && !anyNow && firstLater === -1 && <Entry time="Now" state="marker" icon="timer" compact last title={`${clockOf(now)}. Nothing else is due today.`} />}
            </BranchList>
          </BranchGroup>
        </BranchTree>
      </div>
    </section>
  )
}
