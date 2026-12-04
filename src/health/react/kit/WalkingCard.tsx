import { useReducer, useState } from 'react'
import { useCountUp } from '../../../ui/motion'
import { requestRefresh } from '../../core/events'
import { currentWalking, setStepGoal, statsFor, stepGoal } from '../../data/walking'
import type { Walking } from '../../data/walking'
import { HSegmented } from '../ui'
import { BarChart } from './BarChart'
import { dayName, hour12, n0 } from './format'
import { KitCard, Sub } from './primitives'
import { GoalSheet, Ring } from './Ring'
import { useVersion } from './useVersion'

type View = 'today' | '7' | '30'

function GoalButton({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="-ml-3 mt-1 flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-ink underline decoration-ink/30 underline-offset-4">
      {children}
    </button>
  )
}

function Today({ w, goal, onGoal }: { w: Walking; goal: number; onGoal: () => void }) {
  const steps = w.days[w.days.length - 1].steps ?? w.hourly.reduce<number>((a, v) => a + (v ?? 0), 0)
  const shown = useCountUp(steps, 'walk-today')
  const left = Math.max(0, goal - steps)
  const hours = w.hourly
  const peak = hours.reduce<number>((b, v, i) => ((v ?? 0) > (hours[b] ?? 0) ? i : b), 0)
  const pct = Math.round(Math.min(1, steps / goal) * 100)
  return (
    <>
      <div className="flex items-center gap-4">
        <Ring pct={steps / goal} size={88} stroke={9} tone="var(--c)">
          <b className="text-lg font-bold tabular-nums text-ink">{pct}%</b>
        </Ring>
        <div className="min-w-0 flex-1">
          <b className="block type-greeting tabular-nums text-ink">{Math.round(shown).toLocaleString()}</b>
          <span className="text-[0.9375rem] text-ink-2">steps today</span>
          <Sub>{steps >= goal ? 'Goal reached.' : `${n0(left)} to go, about ${Math.max(1, Math.round(left / 100))} min of walking.`}</Sub>
          <GoalButton onClick={onGoal}>{`Goal ${n0(goal)}`}</GoalButton>
        </div>
      </div>
      {(hours[peak] ?? 0) > 0 ? (
        <>
          <BarChart
            label="Steps by hour, today"
            labels={hours.map((_, h) => (h % 6 === 0 ? hour12(h) : String(h)))}
            values={hours}
            mark={peak}
            height={150}
            showLabel={(i) => i % 6 === 0}
            title={(i) => `${hour12(i)} to ${hour12((i + 1) % 24)}`}
            body={(_i, v) => `${n0(v)} steps`}
          />
          <Sub>{`Most steps ${hour12(peak)} to ${hour12((peak + 1) % 24)}, ${n0(hours[peak] ?? 0)} steps.`}</Sub>
        </>
      ) : (
        <Sub>No steps counted yet today.</Sub>
      )}
    </>
  )
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <span className="block text-sm text-ink-2">{label}</span>
      <b className="block text-lg font-bold tabular-nums text-ink">{value}</b>
      {sub && <span className="block text-sm text-ink-2">{sub}</span>}
    </div>
  )
}

function Range({ w, count, goal, onGoal }: { w: Walking; count: 7 | 30; goal: number; onGoal: () => void }) {
  const days = w.days.slice(-count)
  const st = statsFor(days, goal)
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <Tile label="Average a day" value={n0(st.avg)} sub={`${Math.round((st.avg / goal) * 100)}% of goal`} />
        <Tile label="Best day" value={st.best ? n0(st.best.steps) : '–'} sub={st.best ? dayName(st.best.date) : ''} />
        <Tile label="Days on goal" value={`${st.onGoal} of ${st.counted}`} />
        <Tile label="Streak" value={`${st.streak} day${st.streak === 1 ? '' : 's'}`} sub="in a row" />
      </div>
      <BarChart
        label={`Steps each day, last ${count} days`}
        labels={days.map((d) => (count === 7 ? d.date.toLocaleDateString([], { weekday: 'short' }) : String(d.date.getDate())))}
        values={days.map((d) => d.steps)}
        goal={goal}
        height={190}
        showLabel={count === 7 ? undefined : (i) => i % 5 === 0 || i === days.length - 1}
        title={(i) => dayName(days[i].date)}
        body={(_i, v) => `${n0(v)} steps${v >= goal ? ' · goal reached' : ` · ${n0(goal - v)} short`}`}
      />
      <GoalButton onClick={onGoal}>{`Goal ${n0(goal)} steps a day · change`}</GoalButton>
      <details className="group mt-1">
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center rounded-full bg-surface-2 px-4 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">Show the numbers</summary>
        <ul className="mt-2">
          {[...days].reverse().map((d) => (
            <li key={d.date.getTime()} className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
              <b className="font-semibold text-ink">{dayName(d.date)}</b>
              <span className="tabular-nums text-ink-2">{d.steps === null ? 'no data' : `${n0(d.steps)} steps`}</span>
            </li>
          ))}
        </ul>
      </details>
    </>
  )
}

/**
 * Daily walking: steps against the goal as a ring and a number, hour by hour for today and day by day over 7 or 30 days, a few tiles
 * (average, best day, days on goal, streak), and the full list behind "Show the numbers". Touch a bar to read it. The goal button
 * opens a small sheet to change the daily steps. Nothing when there are no steps. Reads the walking data itself.
 */
export function WalkingCard() {
  useVersion()
  const [view, setView] = useState<View>('today')
  const [editing, setEditing] = useState(false)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const w = currentWalking()
  if (!w || (!w.days.some((d) => d.steps !== null) && !w.hourly.some((v) => v))) return null
  const goal = stepGoal()
  return (
    <>
      <KitCard slug="activity">
        <div className="mb-3">
          <HSegmented<View> label="Walking range" options={[['today', 'Today'], ['7', '7 days'], ['30', '30 days']]} value={view} onChange={setView} />
        </div>
        {view === 'today' ? <Today w={w} goal={goal} onGoal={() => setEditing(true)} /> : <Range key={view} w={w} count={view === '7' ? 7 : 30} goal={goal} onGoal={() => setEditing(true)} />}
      </KitCard>
      {editing && (
        <GoalSheet
          title="Daily step goal"
          label="Steps a day"
          value={goal}
          min={1000}
          max={50000}
          step={500}
          rangeText="Pick a goal between 1,000 and 50,000 steps."
          hint="About 8,000 steps a day is a common reference. The best goal is one you can keep."
          onSave={(v) => {
            setStepGoal(v)
            redraw()
            requestRefresh()
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  )
}
