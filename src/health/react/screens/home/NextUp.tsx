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
import { WATER_STEP, addWater, waterOn } from '../../../data/water'
import { HealthIcon } from '../../../ui/HealthIcon'
import { bodyState } from '../../body/bodyState'
import { useHealth } from '../../HealthProvider'
import { useHealthUi } from '../../HealthUi'
import { DetailBlock } from '../../kit/detail'
import { RaysBackdrop } from '../../kit/RaysBackdrop'
import { HButton, HMeter, HSegmented } from '../../ui'
import { AddBar, SCENE_KINDS, Scene, type AddKind } from './NextCards'
import { Deck, type DeckCard } from './NextDeck'
import { useMinute } from '../more/placesInit'
import { SlotsMonth } from './SlotsMonth'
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

/** What a card is called when several lines of the day share it, and which form its "+" opens. */
const PLUS: Partial<Record<PlanItem['kind'], { kind: AddKind; label: string }>> = {
  dose: { kind: 'medicine', label: 'Add a medicine' },
  gym: { kind: 'gym', label: 'Add gym time' },
  office: { kind: 'office', label: 'Add office hours' },
  commute: { kind: 'office', label: 'Add office hours' },
}

const STATE_WORD: Record<PlanItem['state'], string> = { now: 'Now', done: 'Done', missed: 'Missed', later: 'Later' }

/**
 * One line of the day, flat, as on the Sleep page: its icon in its own colour (green when done, amber when missed), its name, what it is,
 * and its time at the right ("Now" when it is due). The one whose card is in view at the top is lit with a soft background. A marker (where
 * the day has got to) is the same line with no time.
 */
function PlanLine({ id, state, kind, icon, title, detail, time, lit }: { id?: string; state: PlanItem['state'] | 'marker'; kind?: PlanItem['kind']; icon: PlanItem['icon']; title: ReactNode; detail?: ReactNode; time?: string; lit?: boolean }) {
  const done = state === 'done'
  const missed = state === 'missed'
  const hue = done ? 'var(--pin-good)' : missed ? 'var(--pin-watch)' : kind ? HUE[kind] : 'var(--ink-2)'
  const marker = state === 'marker'
  return (
    <li data-plan-id={id} className={`flex items-start gap-4 rounded-2xl py-2.5 ${lit ? '-mx-3 bg-surface-2 px-3' : ''}`}>
      <span aria-hidden="true" className="mt-0.5 flex w-7 shrink-0 justify-center" style={{ color: hue }}>
        <HealthIcon name={done ? 'check' : icon} size={24} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`leading-snug ${marker ? 'text-[0.9375rem] text-ink-2' : `text-[1.0625rem] font-medium ${done ? 'text-ink-2' : 'text-ink'}`}`}>
          {!marker && <span className="sr-only">{`${STATE_WORD[state]}. `}</span>}
          {title}
          {missed && <span className="ml-2 text-xs font-semibold text-[var(--pin-watch)]">Missed</span>}
        </p>
        {detail && <p className="text-[0.9375rem] leading-snug text-ink-2">{detail}</p>}
      </div>
      {time && <span className={`num shrink-0 text-base ${state === 'now' ? 'font-semibold text-ink' : 'text-ink-2'}`}>{state === 'now' ? 'Now' : time}</span>}
    </li>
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
  const { openSheet } = useHealthUi()
  const now = useMinute()
  const [tick, bump] = useReducer((n: number) => n + 1, 0)
  const [doneOpen, setDoneOpen] = useState(false)
  const [askEarly, setAskEarly] = useState(false)
  // The card in view at the top, and the form open on the last card: the line of the day that belongs to the card is lit.
  const [deckAt, setDeckAt] = useState(0)
  const [adding, setAdding] = useState<AddKind | null>(null)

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
  // One card for each thing still to do. Things of one kind that have a picture share a card, the first one still to do (three glasses of
  // water do not need three bottles); the rest, with a form or a question of their own, each have theirs. The last card is for adding.
  const picture = new Set<PlanItem['kind']>(SCENE_KINDS)
  const stack: { key: string; item: PlanItem; ids: string[] }[] = []
  for (const x of open) {
    const same = picture.has(x.kind) ? stack.find((c) => c.item.kind === x.kind) : undefined
    if (same) same.ids.push(x.id)
    else stack.push({ key: picture.has(x.kind) ? x.kind : x.id, item: x, ids: [x.id] })
  }
  const at = Math.max(0, Math.min(deckAt, stack.length)) // stack.length is the card for adding
  const lit = new Set(stack[at]?.ids ?? [])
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

  /** The buttons of a card that has no picture: breathing, bedtime and the check-in. */
  const actions = (i: PlanItem): ReactNode => {
    switch (i.kind) {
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
      default:
        return null
    }
  }

  /** The card of a thing still to do: the picture and buttons that go with it, or its words and buttons. */
  const cardOf = (c: { key: string; item: PlanItem }): DeckCard => {
    const i = c.item
    const when = i.state === 'now' ? 'Now' : i.state === 'missed' ? `Missed, ${clockOf(i.at)}` : clockOf(i.at)
    const plus = PLUS[i.kind]
    return {
      key: c.key,
      label: i.title,
      icon: i.icon,
      hue: HUE[i.kind],
      meta: when,
      plus: plus && {
        label: plus.label,
        onClick: () => {
          haptics.select()
          setAdding(plus.kind)
          setDeckAt(stack.length)
        },
      },
      children: picture.has(i.kind) ? (
        <>
          {i.kind !== 'water' && <p className="text-[0.9375rem] leading-snug text-ink-2">{i.detail}</p>}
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
        </>
      ) : (
        <>
          <p className="text-[0.9375rem] leading-snug text-ink-2">{i.detail}</p>
          {actions(i)}
        </>
      ),
    }
  }
  const cards: DeckCard[] = [
    ...stack.map(cardOf),
    { key: 'add', label: 'Add to your day', icon: 'plus', hue: 'var(--h-body)', meta: 'A medicine, gym time or office hours', children: <AddBar data={data} open={adding} onOpen={setAdding} onChange={changed} /> },
  ]

  return (
    <section aria-label="What to do next" className="relative isolate pt-4">
      {rays !== 'off' && (
        <div className={`absolute -inset-x-5 -top-6 -z-10 h-80 transition-opacity duration-[1400ms] ${rays === 'on' ? 'opacity-100' : 'opacity-0'}`}>
          <RaysBackdrop color="#1f9d62" darkColor="#3ec486" strength={1} className="size-full" />
        </div>
      )}
      <h2 className="text-[1.375rem] font-medium leading-tight text-ink">Today’s plan</h2>
      <p className="mt-1 flex items-center gap-1.5 text-[0.9375rem] text-ink-2">
        <HealthIcon name="check" size={16} />
        <span>
          <span key={doneCount} className={`tabular-nums ${up ? 'plan-bump' : 'inline-block'}`}>
            {doneCount}
          </span>
          {` of ${total} done`}
        </span>
      </p>
      <div className="plan-meter mt-3">
        <HMeter label={`${doneCount} of ${total} things done today`} fraction={total ? doneCount / total : 0} tone="var(--pin-good)" />
      </div>

      {nudges === false && (
        <div className="mt-4 flex items-center gap-3">
          <p className="min-w-0 flex-1 text-[0.9375rem] leading-snug text-ink-2">Get a nudge at your usual times to eat, drink water and walk.</p>
          <HButton tone="soft" onClick={() => void turnOnNudges()}>
            Turn on
          </HButton>
        </div>
      )}
      {nudges === true && <p className="mt-3 text-[0.9375rem] leading-snug text-ink-2">Nudges are on, at your usual times. Change them in More.</p>}

      <div className="mt-5">
        <Deck cards={cards} index={at} onIndex={setDeckAt} />
      </div>

      <DetailBlock title="Still to do" className="mt-9">
        <ul aria-label="Still to do" className="mt-2">
          {open.map((i, k) => (
            <Fragment key={i.id}>
              {/* Where the day has got to, when nothing is due this minute: between what has gone by and what is still to come. */}
              {!anyNow && i.id === firstLaterId && <PlanLine state="marker" icon="timer" title={`${clockOf(now)}. Nothing is due right now.`} />}
              <PlanLine
                id={i.id}
                lit={lit.has(i.id)}
                state={i.state}
                kind={i.kind}
                icon={i.icon}
                title={i.title}
                detail={i.kind === 'water' ? <Tween text={i.detail} /> : i.detail}
                time={clockOf(i.at)}
              />
              {k === open.length - 1 && !anyNow && firstLater === -1 && <PlanLine state="marker" icon="timer" title={`${clockOf(now)}. Nothing else is due today.`} />}
            </Fragment>
          ))}
          {/* The day ahead is done: say so, not with a gap. */}
          {open.length === 0 && <PlanLine state="marker" icon="check" title="Everything is done for today. Nicely done." />}
        </ul>
      </DetailBlock>

      {done.length > 0 && (
        <DetailBlock title="Done today" className="mt-8">
          <button
            type="button"
            aria-expanded={doneOpen}
            onClick={() => {
              haptics.select()
              setDoneOpen((o) => !o)
            }}
            className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-2xl text-left text-[0.9375rem] text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <span className="min-w-0 flex-1">{doneOpen ? 'Hide what is done' : `Show the ${done.length} done`}</span>
            <span aria-hidden="true" className={`shrink-0 transition-transform motion-reduce:transition-none ${doneOpen ? 'rotate-90' : ''}`}>
              <HealthIcon name="chevron" size={18} />
            </span>
          </button>
          {doneOpen && (
            <ul aria-label="Done today" className="mt-1">
              {done.map((i) => (
                <PlanLine key={i.id} id={i.id} lit={lit.has(i.id)} state="done" kind={i.kind} icon={i.icon} title={i.title} detail={i.detail} time={clockOf(i.at)} />
              ))}
            </ul>
          )}
        </DetailBlock>
      )}

      <SlotsMonth today={new Date(now)} />
    </section>
  )
}
