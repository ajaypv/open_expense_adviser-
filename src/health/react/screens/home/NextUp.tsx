import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { BouncyAccordion } from '@/components/motion/bouncy-accordion'
import { confetti } from '@/components/motion/confetti'
import { SwipeableList, type SwipeAction, type SwipeableListItem, type SwipeableListValue } from '@/components/motion/swipeable-list'
import { useToday } from '../../../../data/useToday'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { askPermission, prefs, remindersAvailable, savePrefs, syncReminders } from '../../../core/reminders'
import { HABITS, answersOn, setAnswer } from '../../../data/checkin'
import { dayPlan, planProgress } from '../../../data/dayPlan'
import type { PlanItem } from '../../../data/dayPlan'
import type { AppData } from '../../../data/health'
import { intakeFor, logIntake } from '../../../data/records'
import { setSlotDone } from '../../../data/slots'
import { WATER_STEP, addWater, waterOn } from '../../../data/water'
import { HealthIcon } from '../../../ui/HealthIcon'
import { bodyState } from '../../body/bodyState'
import { useHealth } from '../../HealthProvider'
import { useHealthUi } from '../../HealthUi'
import { HButton, HSegmented } from '../../ui'
import { AddBar, SCENE_KINDS, Scene, type AddKind } from './NextCards'
import { Deck, type DeckCard } from './NextDeck'
import { NextRing } from './NextRing'
import { useMinute } from '../more/placesInit'
import { SlotsMonth } from './SlotsMonth'
import './nextUp.css'

export const clockOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Each kind of thing has its own colour, as it does elsewhere in the app: food amber, water blue, walking green, medicine red, sleep indigo, the check-in teal, breathing purple. */
export const HUE: Record<PlanItem['kind'], string> = {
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
type LineProps = { id?: string; state: PlanItem['state'] | 'marker'; kind?: PlanItem['kind']; icon: PlanItem['icon']; title: ReactNode; detail?: ReactNode; time?: string; lit?: boolean }

/** What is inside a line: the icon, the words and the time. It is the whole line in a list, and the face of a row you can swipe. */
function PlanLineBody({ id, state, kind, icon, title, detail, time }: LineProps) {
  const done = state === 'done'
  const missed = state === 'missed'
  const hue = done ? 'var(--pin-good)' : missed ? 'var(--pin-watch)' : kind ? HUE[kind] : 'var(--ink-2)'
  const marker = state === 'marker'
  return (
    <div data-plan-id={id} className="flex items-start gap-4">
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
    </div>
  )
}

function PlanLine({ lit, ...line }: LineProps) {
  return (
    <li className={`rounded-2xl py-2.5 ${lit ? '-mx-3 bg-surface-2 px-3' : ''}`}>
      <PlanLineBody {...line} />
    </li>
  )
}

/** Where the middle of a dot is from the top of its row, so the line that joins the dots can start and end there. */
const DOT_AT = '1.46rem'

/**
 * One stop on the timeline of what is still to do: a dot in the thing's colour on a line that joins it to the next, its time above its name
 * (Now, in bold, when it is due), a line about it, and its icon in a round tile at the right. A marker (where the day has got to) is the same
 * stop with a hollow dot and no tile. The line runs the full height of a stop, so stacked stops are one line; the first starts at its dot and
 * the last ends at its.
 */
export function TimelineStop({ id, state, kind, icon, title, detail, time, lit, first, last, tone }: LineProps & { first?: boolean; last?: boolean; tone?: string }) {
  const missed = state === 'missed'
  const marker = state === 'marker'
  // `tone` puts every stop in one colour (the Overview's Up next); without it each kind has its own.
  const hue = missed ? 'var(--pin-watch)' : (tone ?? (kind ? HUE[kind] : 'var(--ink-2)'))
  return (
    <div data-plan-id={id} className={`relative flex items-start gap-3 rounded-2xl px-2 py-3 ${lit ? 'bg-ink/[0.07]' : ''}`}>
      <span aria-hidden="true" className="absolute left-[1.04rem] w-px bg-ink/25" style={{ top: first ? DOT_AT : 0, bottom: last ? `calc(100% - ${DOT_AT})` : 0 }} />
      <span
        aria-hidden="true"
        className="relative z-[1] ml-1 mt-[0.4rem] size-2.5 shrink-0 rounded-full bg-surface-2"
        style={marker ? { boxShadow: 'inset 0 0 0 1.5px var(--ink-2)' } : { background: hue }}
      />
      <div className="min-w-0 flex-1">
        {!marker && <span className="sr-only">{`${STATE_WORD[state]}. `}</span>}
        {!marker && (
          <p className={`text-[0.8125rem] leading-tight ${state === 'now' ? 'font-semibold text-ink' : 'text-ink-2'}`}>
            {state === 'now' ? 'Now' : time}
            {missed && <span className="ml-2 font-semibold text-[var(--pin-watch)]">Missed</span>}
          </p>
        )}
        <p className={marker ? 'text-[0.9375rem] leading-snug text-ink-2' : 'mt-0.5 text-[1.0625rem] font-medium leading-snug text-ink'}>{title}</p>
        {detail && <p className="text-[0.875rem] leading-snug text-ink-2">{detail}</p>}
      </div>
      {!marker && (
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full text-white" style={{ background: hue }}>
          <HealthIcon name={icon} size={18} />
        </span>
      )}
    </div>
  )
}

/** How a swipeable stop sits in the card: flat, on the card's own colour, so the timeline reads as one list; the actions show on a soft rail. */
const ROW_LOOK = { root: 'gap-0', item: 'rounded-none bg-ink/10', rail: 'rounded-none', surface: 'min-h-0 rounded-none border-0 bg-surface-2 p-0 shadow-none' }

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
  const { openSheet, setTab } = useHealthUi()
  const now = useMinute()
  const [tick, bump] = useReducer((n: number) => n + 1, 0)
  const [askEarly, setAskEarly] = useState(false)
  // The row that is swiped open, shared by the lists so only one is open at a time, and the box the cards are in (to bring into view).
  const [swiped, setSwiped] = useState<SwipeableListValue | null>(null)
  const deckBox = useRef<HTMLDivElement>(null)
  const ringBox = useRef<HTMLDivElement>(null)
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
  const anyNow = open.some((i) => i.state === 'now')
  const changed = () => {
    requestRefresh()
    bump()
  }

  // The phone gives a firm tap for something finished (the number in the ring rolls up by itself).
  const prevDone = useRef(doneCount)
  useEffect(() => {
    if (doneCount > prevDone.current) haptics.success()
    prevDone.current = doneCount
  }, [doneCount])

  // The last thing of the day done: one burst of confetti from the ring. Only when it happens here, not on every visit. It draws nothing with
  // reduced motion, and nothing is left running once the pieces have gone.
  const allDone = total > 0 && open.length === 0
  const wasAllDone = useRef(allDone)
  useEffect(() => {
    const finished = allDone && !wasAllDone.current
    wasAllDone.current = allDone
    if (finished) void confetti({ origin: ringBox.current ?? undefined, count: 70 })
  }, [allDone])

  /** One segment of the ring for each thing in the day: its colour once done, a faint trace of it before. */
  const segments = items.map((i) => ({ id: i.id, name: i.title, value: 1, color: i.state === 'done' ? HUE[i.kind] : i.state === 'now' ? `color-mix(in oklab, ${HUE[i.kind]} 72%, var(--bg))` : `color-mix(in oklab, ${HUE[i.kind]} 40%, var(--bg))` }))
  const segmentTimes = Object.fromEntries(items.map((i) => [i.id, clockOf(i.at)]))
  const upNext = open[0] ? `Next: ${open[0].title}, ${open[0].state === 'now' ? 'now' : clockOf(open[0].at)}` : 'All done. Nicely done.'

  /** Brings the card a line belongs to into view, at the top of the page's cards. */
  const showCard = (i: PlanItem) => {
    const card = stack.findIndex((c) => c.ids.includes(i.id))
    if (card < 0) return
    haptics.select()
    setDeckAt(card)
    deckBox.current?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  /** What a swipe to the right does on a line: the one thing that can be done about it right there, the same as its card offers. */
  const quick = (i: PlanItem): SwipeAction | undefined => {
    const act = (id: string, label: string, icon: PlanItem['icon'], onClick: () => void, tone?: SwipeAction['tone']): SwipeAction => ({ id, label, tone, onClick, icon: <HealthIcon name={icon} size={18} /> })
    switch (i.kind) {
      case 'water':
        return act('water', `Add ${WATER_STEP} ml`, i.icon, () => {
          addWater(new Date(now), WATER_STEP)
          haptics.success()
          changed()
        }, 'primary')
      case 'dose':
        return i.dose && !intakeFor(i.dose.medId, i.dose.at)
          ? act('take', 'Take', 'check', () => {
              haptics.success()
              logIntake(i.dose!.medId, i.dose!.at, 'taken')
              changed()
            }, 'success')
          : undefined
      case 'gym':
        return i.slot
          ? act('done', 'Mark done', 'check', () => {
              haptics.success()
              setSlotDone(i.slot!, new Date(now), true)
              changed()
            }, 'success')
          : undefined
      case 'meal':
        return act('meal', 'Log a meal', i.icon, () => openSheet('food', { mode: 'search' }))
      case 'walk':
      case 'commute':
        return act('activity', 'See activity', i.icon, () => setTab('activity'))
      case 'breathe':
      case 'bed':
        return act('breathe', 'Breathe', i.icon, () => openSheet('breathing'))
      case 'checkin':
        return act('answer', 'Answer now', 'check', () => {
          setAskEarly(true)
          showCard(i)
        })
      default:
        return undefined
    }
  }

  /** A line of what is still to do as a row: swipe right to do it, left to see its card. */
  const rowOf = (i: PlanItem, first: boolean, last: boolean): SwipeableListItem => {
    const q = quick(i)
    return {
      id: i.id,
      title: i.title,
      leftActions: q ? [q] : undefined,
      rightActions: [
        {
          id: 'show',
          label: 'Show its card',
          icon: (
            <span className="-rotate-90">
              <HealthIcon name="chevron" size={18} />
            </span>
          ),
          onClick: () => showCard(i),
        },
      ],
      content: (
        <TimelineStop
          id={i.id}
          state={i.state}
          kind={i.kind}
          icon={i.icon}
          title={i.title}
          detail={i.kind === 'water' ? <Tween text={i.detail} /> : i.detail}
          time={clockOf(i.at)}
          lit={lit.has(i.id)}
          first={first}
          last={last}
        />
      ),
    }
  }
  // Where the day has got to, when nothing is due this minute, sits between what has gone by and what is still to come.
  const cut = anyNow || firstLater === -1 ? open.length : firstLater
  const marker = open.length === 0 ? null : anyNow ? null : firstLater === -1 ? `${clockOf(now)}. Nothing else is due today.` : `${clockOf(now)}. Nothing is due right now.`
  const afterN = open.length - cut
  const before = open.slice(0, cut).map((i, k) => rowOf(i, k === 0, k === cut - 1 && !marker && afterN === 0))
  const after = open.slice(cut).map((i, k) => rowOf(i, cut === 0 && !marker && k === 0, k === afterN - 1))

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
      {/* The day as a ring beside its heading: one segment for each thing, filled as it is done. */}
      <div className="flex items-center gap-4">
        {total > 0 && (
          <div ref={ringBox} className="shrink-0">
            <NextRing segments={segments} times={segmentTimes} done={doneCount} total={total} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.375rem] font-medium leading-tight text-ink">Today’s plan</h2>
          <p className="mt-1 text-[0.9375rem] leading-snug text-ink-2">{`${doneCount} of ${total} done`}</p>
          <p className="mt-1.5 text-[0.9375rem] font-medium leading-snug text-ink">{upNext}</p>
        </div>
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

      <div ref={deckBox} className="mt-5">
        <Deck cards={cards} index={at} onIndex={setDeckAt} />
      </div>

      {/* What is still to do, as rows: swipe one right to do the one thing that can be done about it, or left to bring up its card. */}
      <section aria-labelledby="still-to-do" className="mt-9 rounded-3xl bg-surface-2 px-3 pb-2 pt-4">
        <h3 id="still-to-do" className="px-2 text-[1.0625rem] font-medium leading-tight text-ink">
          Still to do
        </h3>
        <div role="group" aria-label="Still to do" className="ai-scope mt-1">
          {before.length > 0 && <SwipeableList items={before} value={swiped} onValueChange={setSwiped} classNames={ROW_LOOK} />}
          {marker && <TimelineStop state="marker" icon="timer" title={marker} first={cut === 0} last={afterN === 0} />}
          {after.length > 0 && <SwipeableList items={after} value={swiped} onValueChange={setSwiped} classNames={ROW_LOOK} />}
          {/* The day ahead is done: say so, not with a gap. */}
          {open.length === 0 && <TimelineStop state="marker" icon="check" title="Everything is done for today. Nicely done." first last />}
        </div>
      </section>

      {done.length > 0 && (
        <div className="ai-scope mt-8">
          <BouncyAccordion
            onValueChange={() => haptics.select()}
            items={[
              {
                id: 'done',
                title: `Done today, ${done.length}`,
                icon: <HealthIcon name="check" size={16} />,
                description: (
                  <ul aria-label="Done today">
                    {done.map((i) => (
                      <PlanLine key={i.id} id={i.id} lit={lit.has(i.id)} state="done" kind={i.kind} icon={i.icon} title={i.title} detail={i.detail} time={clockOf(i.at)} />
                    ))}
                  </ul>
                ),
              },
            ]}
          />
        </div>
      )}

      <SlotsMonth today={new Date(now)} />
    </section>
  )
}
