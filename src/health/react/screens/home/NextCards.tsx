import { useEffect, useState, type ReactNode } from 'react'
import { ClickBurst } from '@/components/motion/click-burst'
import { HoldActionButton } from '@/components/motion/hold-action-button'
import { haptics } from '../../../core/haptics'
import { syncReminders } from '../../../core/reminders'
import { calorieGoal } from '../../../data/goals'
import { inRange, totalsOf } from '../../../data/food'
import type { PlanItem } from '../../../data/dayPlan'
import type { AppData } from '../../../data/health'
import { addMedication, intakeFor, logIntake } from '../../../data/records'
import { addSlot, allSlots, minutesOfClock, removeSlot, setSlotDone, type SlotKind } from '../../../data/slots'
import { stepGoal } from '../../../data/walking'
import { WATER_GOAL, WATER_STEP } from '../../../data/water'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { useHealthUi } from '../../HealthUi'
import { WaterBottle } from '../../kit/WaterBottle'
import { HButton } from '../../ui'
import { BowlScene, DeskScene, LiftScene, PillScene, WalkScene, type BreakIdea } from './NextScenes'

const clockOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const minuteClock = (min: number) => clockOf(new Date(2000, 0, 1, Math.floor(min / 60), min % 60).getTime())
const r0 = (n: number) => Math.round(n).toLocaleString()
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** A soft button on a grey panel needs its own white to be seen. */
const SOFT = 'bg-surface! shadow-[0_0_0_1px_var(--ring)]'

/** The kinds of the plan that have a picture of their own. */
export const SCENE_KINDS: PlanItem['kind'][] = ['water', 'meal', 'dose', 'walk', 'commute', 'gym', 'office']

/** What a picture and its buttons sit in: the card they are on is the grey. */
const Panel = ({ children }: { children: ReactNode }) => <div>{children}</div>

const field = 'select-text h-11 w-full min-w-0 rounded-xl bg-surface px-3 text-[0.9375rem] text-ink outline-none shadow-[0_0_0_1px_var(--ring)] focus-visible:ring-2 focus-visible:ring-[var(--ink)]'

function Form({ onSave, onCancel, saveLabel, children }: { onSave: () => void; onCancel: () => void; saveLabel: string; children: ReactNode }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave()
      }}
      className="mt-3 grid gap-2.5 rounded-2xl bg-surface p-3.5"
    >
      {children}
      <div className="flex gap-2">
        <HButton type="submit">{saveLabel}</HButton>
        <HButton type="button" tone="soft" className={SOFT} onClick={onCancel}>
          Cancel
        </HButton>
      </div>
    </form>
  )
}

function DayPicker({ value, onChange }: { value: number[]; onChange: (d: number[]) => void }) {
  return (
    <div role="group" aria-label="Days" className="flex justify-between gap-1">
      {DAYS.map((d, i) => {
        const on = value.includes(i)
        return (
          <button
            key={i}
            type="button"
            aria-pressed={on}
            aria-label={DAY_NAMES[i]}
            onClick={() => onChange(on ? value.filter((x) => x !== i) : [...value, i])}
            className={`grid size-10 place-items-center rounded-full text-sm font-semibold outline-none transition-colors duration-150 active:scale-95 ${on ? 'bg-ink text-[var(--btn-ink)]' : 'bg-surface text-ink-2 shadow-[0_0_0_1px_var(--ring)]'}`}
          >
            {d}
          </button>
        )
      })}
    </div>
  )
}

const IDEAS: { id: Exclude<BreakIdea, 'desk'>; label: string; icon: IconName; tip: string }[] = [
  { id: 'walk', label: 'Walk a lap', icon: 'steps', tip: 'A lap of the office takes two minutes and adds a couple of hundred steps.' },
  { id: 'stretch', label: 'Stretch', icon: 'flower', tip: 'Stand, reach up and roll your shoulders. It undoes an hour of sitting.' },
  { id: 'game', label: 'Quick game', icon: 'zap', tip: 'Keep the ball up with taps. Two minutes away from the screen clears your head.' },
]

/**
 * The picture and buttons for one line of the plan, shown under it: a bottle for water, a bowl for a meal, a capsule and a glass for a dose,
 * a walker for the walk (and for the way to the office), a barbell for gym time, a desk and ideas for a break for office hours. The same
 * things the line used to offer as plain buttons, now with something to look at.
 */
export function Scene({
  item,
  items,
  now,
  data,
  ml,
  onWaterAdd,
  onWaterRemove,
  onChange,
}: {
  item: PlanItem
  items: PlanItem[]
  now: number
  data: AppData
  ml: number
  onWaterAdd: () => void
  onWaterRemove: () => void
  onChange: () => void
}) {
  const { openSheet, setTab } = useHealthUi()
  const [n, setN] = useState(0)
  const [idea, setIdea] = useState<BreakIdea>('desk')

  switch (item.kind) {
    case 'water':
      return (
        <Panel>
          <div className="flex items-center gap-4">
            <WaterBottle ml={ml} goal={WATER_GOAL} className="h-[9.5rem] w-auto shrink-0" />
            <div className="min-w-0 flex-1">
              <p aria-live="polite">
                <b className="num text-[1.75rem] font-semibold tracking-tight text-ink">{r0(ml)}</b>
                <small className="text-[0.9375rem] text-ink-2">{` of ${r0(WATER_GOAL)} ml`}</small>
              </p>
              <p className="mt-0.5 text-[0.9375rem] text-ink-2">{ml >= WATER_GOAL ? 'Goal reached. Well done.' : `${Math.max(0, Math.ceil((WATER_GOAL - ml) / WATER_STEP))} more glasses to go.`}</p>
              <div className="relative mt-3 flex items-center gap-2">
                {/* A small burst of stars and dots from where the button is pressed: beUI's Click Burst. */}
                <ClickBurst colors={['#2f7fd6', '#6ab0f5', '#1f9d62']} count={10} spread={30}>
                  <HButton
                    className="plan-press whitespace-nowrap"
                    onClick={() => {
                      setN((x) => x + 1)
                      onWaterAdd()
                    }}
                  >{`Add ${WATER_STEP} ml`}</HButton>
                </ClickBurst>
                {ml > 0 && (
                  <HButton tone="soft" className={`plan-press ${SOFT}`} aria-label={`Remove ${WATER_STEP} ml of water`} onClick={onWaterRemove}>
                    −
                  </HButton>
                )}
                {n > 0 && (
                  <span key={n} aria-hidden="true" className="plan-float rounded-full bg-[var(--pin-good)] px-2.5 py-1 text-xs font-bold tabular-nums text-white">
                    {`+${WATER_STEP} ml`}
                  </span>
                )}
              </div>
            </div>
          </div>
        </Panel>
      )

    case 'meal': {
      const start = new Date(now).setHours(0, 0, 0, 0)
      const eaten = totalsOf(inRange(start, now)).kcal
      const goal = calorieGoal()
      return (
        <Panel>
          <div className="flex items-center gap-3">
            <div className="w-[54%] shrink-0">
              <BowlScene fraction={eaten / goal} steaming={item.state === 'now'} />
            </div>
            <p className="min-w-0 flex-1">
              <b className="num text-[1.5rem] font-semibold tracking-tight text-ink">{r0(eaten)}</b>
              <small className="block text-[0.9375rem] text-ink-2">{`of ${r0(goal)} kcal today`}</small>
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <HButton onClick={() => openSheet('chat', { start: 'meal' })} className="plan-press flex items-center gap-2">
              <HealthIcon name="camera" size={18} />
              Take a photo
            </HButton>
            <HButton tone="soft" className={`plan-press ${SOFT}`} onClick={() => openSheet('food', { mode: 'search' })}>
              Type or search
            </HButton>
          </div>
        </Panel>
      )
    }

    case 'dose': {
      const doses = items.filter((i) => i.kind === 'dose')
      const answer = item.dose ? intakeFor(item.dose.medId, item.dose.at) : undefined
      const took = doses.filter((d) => d.dose && intakeFor(d.dose.medId, d.dose.at)?.status === 'taken').length
      const due = item.state === 'now' || item.state === 'missed'
      return (
        <Panel>
          <div className="flex items-center gap-3">
            <div className="w-[54%] shrink-0">
              <PillScene taken={answer?.status === 'taken'} color="var(--h-heart)" doses={doses.length} took={took} />
            </div>
            <p className="min-w-0 flex-1 text-[0.9375rem] leading-snug text-ink-2">{answer ? (answer.status === 'taken' ? 'Taken. Nicely done.' : 'Skipped for now.') : due ? 'Take it with a glass of water.' : `Due at ${clockOf(item.at)}.`}</p>
          </div>
          {!answer && due && item.dose && (
            <div className="mt-3 flex flex-wrap gap-2">
              {/* Held for a moment, so a medicine is never logged by a stray tap: beUI's Hold Action Button, with the liquid in the app's green. */}
              <HoldActionButton
                type="horizontal"
                holdDuration={800}
                holdingLabel="Keep holding"
                completeLabel="Taken"
                className="ai-scope plan-press h-11 min-w-0 px-5 text-[0.9375rem]"
                fillClassName="bg-[var(--pin-good)] [&_svg]:text-[var(--pin-good)]"
                onHoldComplete={() => {
                  haptics.success()
                  logIntake(item.dose!.medId, item.dose!.at, 'taken')
                  onChange()
                }}
              >
                Hold to take
              </HoldActionButton>
              <HButton
                tone="soft"
                className={`plan-press ${SOFT}`}
                onClick={() => {
                  logIntake(item.dose!.medId, item.dose!.at, 'skipped')
                  onChange()
                }}
              >
                Skip
              </HButton>
            </div>
          )}
        </Panel>
      )
    }

    case 'walk': {
      const steps = data.byId.get('steps')?.today ?? null
      const goal = stepGoal()
      return (
        <Panel>
          <WalkScene mode="steps" progress={steps === null ? 0 : steps / goal} color="var(--h-activity)" />
          <p className="mt-2 flex items-baseline gap-1.5">
            <b className="num text-[1.5rem] font-semibold tracking-tight text-ink">{steps === null ? '–' : r0(steps)}</b>
            <small className="text-[0.9375rem] text-ink-2">{`of ${r0(goal)} steps`}</small>
          </p>
          <div className="mt-2.5">
            <HButton tone="soft" className={`plan-press ${SOFT}`} onClick={() => setTab('activity')}>
              See activity
            </HButton>
          </div>
        </Panel>
      )
    }

    case 'commute':
      return (
        <Panel>
          <WalkScene mode="route" color="var(--h-activity)" />
          <p className="mt-2 text-[0.9375rem] leading-snug text-ink-2">Out the door and on foot: it counts toward your steps before the day has started.</p>
        </Panel>
      )

    case 'gym': {
      const isDone = item.state === 'done'
      return (
        <Panel>
          <div className="w-[70%] max-w-[15rem]">
            <LiftScene color="var(--h-stress)" done={isDone} />
          </div>
          {item.slot && (
            <div className="mt-2.5">
              <HButton
                tone={isDone ? 'soft' : undefined}
                className={`plan-press ${isDone ? SOFT : ''}`}
                aria-pressed={isDone}
                onClick={() => {
                  haptics.success()
                  setSlotDone(item.slot!, new Date(now), !isDone)
                  onChange()
                }}
              >
                {isDone ? 'Undo' : 'Mark done'}
              </HButton>
            </div>
          )}
        </Panel>
      )
    }

    case 'office':
      return (
        <Panel>
          <DeskScene idea={idea} color="var(--h-sleep)" />
          <p className="mt-2 text-[0.9375rem] leading-snug text-ink-2">{idea === 'desk' ? 'Between meetings, a short break keeps your energy up. Pick one:' : IDEAS.find((x) => x.id === idea)?.tip}</p>
          <div role="group" aria-label="Break ideas" className="mt-2.5 flex flex-wrap gap-2">
            {IDEAS.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={idea === x.id}
                onClick={() => {
                  haptics.select()
                  setIdea((cur) => (cur === x.id ? 'desk' : x.id))
                }}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[0.875rem] font-semibold outline-none transition-colors duration-150 active:scale-95 ${idea === x.id ? 'bg-ink text-[var(--btn-ink)]' : 'bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]'}`}
              >
                <HealthIcon name={x.icon} size={15} />
                {x.label}
              </button>
            ))}
          </div>
        </Panel>
      )

    default:
      return null
  }
}

/**
 * The row of things that can be added to the day: a medicine, gym time, office hours. Each opens its form under the row; what is added
 * shows in the plan at its time. What has been set is listed under, each with a way to take it away.
 */
export type AddKind = 'medicine' | SlotKind

export function AddBar({ data, open, onOpen, onChange }: { data: AppData; open: AddKind | null; onOpen: (k: AddKind | null) => void; onChange: () => void }) {
  const setOpen = onOpen
  const [name, setName] = useState('')
  const [dose, setDose] = useState('')
  const [time, setTime] = useState('08:00')
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('18:00')
  const [end, setEnd] = useState('17:30')
  const [commute, setCommute] = useState('15')
  const [days, setDays] = useState<number[]>([1, 3, 5])
  const slots = allSlots()

  // Whichever way a form is opened (the chips here, or the "+" on a card), it starts with usual times and days for its kind.
  useEffect(() => {
    if (open === 'gym') {
      setStart('18:00')
      setDays([1, 3, 5])
    }
    if (open === 'office') {
      setStart('09:00')
      setEnd('17:30')
      setDays([1, 2, 3, 4, 5])
    }
  }, [open])
  const choose = (k: AddKind) => {
    haptics.select()
    setOpen(open === k ? null : k)
  }
  const close = () => {
    setOpen(null)
    setName('')
    setDose('')
    setTitle('')
    onChange()
  }
  const saveMedicine = () => {
    if (!name.trim()) return
    addMedication({ name: name.trim().slice(0, 60), kind: 'medicine', dose: dose.trim().slice(0, 40), times: [time], source: 'manual' })
    void syncReminders(data)
    haptics.success()
    close()
  }
  const saveSlot = (kind: SlotKind) => {
    const s = minutesOfClock(start)
    const e = minutesOfClock(end)
    if (!days.length || (kind === 'office' && e <= s)) return
    addSlot({ kind, title, start: s, end: kind === 'office' ? e : undefined, commute: kind === 'office' ? Math.max(0, Math.min(120, Math.round(Number(commute) || 0))) : undefined, days })
    haptics.success()
    close()
  }

  const chips: { id: 'medicine' | SlotKind; label: string; icon: IconName }[] = [
    { id: 'medicine', label: 'Medicine', icon: 'shield' },
    { id: 'gym', label: 'Gym', icon: 'dumbbell' },
    { id: 'office', label: 'Office', icon: 'briefcase' },
  ]

  return (
    <div>
      <div role="group" aria-label="Add to your day" className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-ink-2">Add</span>
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-expanded={open === c.id}
            onClick={() => choose(c.id)}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[0.875rem] font-semibold outline-none transition-colors duration-150 active:scale-95 ${open === c.id ? 'bg-ink text-[var(--btn-ink)]' : 'bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]'}`}
          >
            <span className={`transition-transform duration-200 ${open === c.id ? 'rotate-45' : ''}`}>
              <HealthIcon name="plus" size={14} />
            </span>
            {c.label}
          </button>
        ))}
      </div>

      {open === 'medicine' && (
        <Form onSave={saveMedicine} onCancel={close} saveLabel="Add medicine">
          <input aria-label="Medicine name" placeholder="Name, for example Vitamin D" value={name} onChange={(e) => setName(e.target.value)} className={field} autoFocus />
          <div className="flex gap-2">
            <input aria-label="Dose" placeholder="Dose, 500 mg" value={dose} onChange={(e) => setDose(e.target.value)} className={field} />
            <input aria-label="Time of day" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${field} w-32 shrink-0`} />
          </div>
        </Form>
      )}
      {(open === 'gym' || open === 'office') && (
        <Form onSave={() => saveSlot(open)} onCancel={close} saveLabel={open === 'gym' ? 'Add gym time' : 'Add office hours'}>
          <input aria-label="Name" placeholder={open === 'gym' ? 'Gym, Run, Yoga' : 'Office, Studio'} value={title} onChange={(e) => setTitle(e.target.value)} className={field} autoFocus />
          <div className="flex items-center gap-2">
            <input aria-label={open === 'gym' ? 'Time' : 'Start'} type="time" value={start} onChange={(e) => setStart(e.target.value)} className={field} />
            {open === 'office' && (
              <>
                <span aria-hidden="true" className="text-ink-2">
                  to
                </span>
                <input aria-label="End" type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={field} />
              </>
            )}
          </div>
          {open === 'office' && (
            <label className="flex items-center gap-2 text-[0.9375rem] text-ink-2">
              <span className="min-w-0 flex-1">Walk to the office, minutes (0 if you do not)</span>
              <input aria-label="Walk to the office, minutes" inputMode="numeric" value={commute} onChange={(e) => setCommute(e.target.value.replace(/\D/g, '').slice(0, 3))} className={`${field} w-20 shrink-0 text-center`} />
            </label>
          )}
          <DayPicker value={days} onChange={setDays} />
        </Form>
      )}

      {slots.length > 0 && (
        <ul aria-label="Your gym and office times" className="mt-3 grid gap-1">
          {slots.map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-[0.8125rem] text-ink-2">
              <span aria-hidden="true">
                <HealthIcon name={s.kind === 'gym' ? 'dumbbell' : 'briefcase'} size={14} />
              </span>
              <span className="min-w-0 flex-1 truncate">{`${s.title}, ${s.days.map((d) => DAY_NAMES[d].slice(0, 3)).join(' ')}, ${minuteClock(s.start)}${s.end ? ` to ${minuteClock(s.end)}` : ''}${s.commute ? `, ${s.commute} min walk` : ''}`}</span>
              <button
                type="button"
                aria-label={`Remove ${s.title}`}
                onClick={() => {
                  removeSlot(s.id)
                  onChange()
                }}
                className="grid size-8 shrink-0 place-items-center rounded-full outline-none active:bg-surface-2"
              >
                <HealthIcon name="close" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
