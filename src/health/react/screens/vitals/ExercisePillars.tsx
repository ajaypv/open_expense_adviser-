import { useEffect, useState } from 'react'
import { RiAddLine, RiCheckLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Health } from '../../../data/health'
import { PILLAR_TARGETS, pillarDone, setPillarDone, setWeeklyExerciseGoal, weekStart, weeklyExerciseGoals, weeklyPillars, type MovementPillar, type PillarTarget } from '../../../data/exercisePillars'
import { readWorkoutDetails } from '../../../data/insights'
import { errText } from '../../../core/util'
import { HMeter } from '../../ui'
import { DetailBlock } from '../../kit/detail'
import { GoalEditor } from '../../kit/GoalEditor'

type Summary = ReturnType<typeof weeklyPillars>

export function ExercisePillars({ now, workoutsAllowed, heartAllowed }: { now: Date; workoutsAllowed: boolean; heartAllowed: boolean }) {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState('')
  const [change, setChange] = useState(0)
  const [logError, setLogError] = useState('')
  useEffect(() => {
    let active = true
    if (!workoutsAllowed) {
      setSummary(null)
      setError('Allow workout access in Health Connect to see weekly exercise.')
      return () => { active = false }
    }
    const read = async () => {
      try {
        const { workouts } = await Health.queryWorkouts({ startDate: weekStart(now).toISOString(), endDate: now.toISOString(), limit: 100, ascending: false })
        const details = heartAllowed ? await readWorkoutDetails(workouts) : new Map()
        if (active) {
          setSummary(weeklyPillars(workouts, details, now))
          setError('')
        }
      } catch (e) {
        if (active) setError(`Could not read weekly workouts: ${errText(e)}`)
      }
    }
    void read()
    return () => { active = false }
  }, [now, workoutsAllowed, heartAllowed])

  let done: Record<MovementPillar, boolean> = { mobility: false, balance: false }
  let unavailable = false
  let goals: Record<PillarTarget, number> = { ...PILLAR_TARGETS }
  try {
    done = { mobility: pillarDone('mobility', now), balance: pillarDone('balance', now) }
    goals = weeklyExerciseGoals()
  } catch {
    unavailable = true
  }
  const toggle = (pillar: MovementPillar) => {
    try {
      setPillarDone(pillar, now, !done[pillar])
      setLogError('')
      setChange(change + 1)
    } catch (e) {
      setLogError(`Could not save this check-in: ${errText(e)}`)
    }
  }
  const changeGoal = (key: PillarTarget, by: number) => {
    try {
      setWeeklyExerciseGoal(key, Math.max(1, Math.min(1000, goals[key] + by)))
      setLogError('')
      setChange((value) => value + 1)
    } catch (e) {
      setLogError(`Could not save your goal: ${errText(e)}`)
    }
  }
  const rows = summary ? [
    { key: 'zone2', label: 'Zone 2', value: Math.round(summary.zone2), target: goals.zone2, unit: 'min', step: 5 },
    { key: 'hard', label: 'Zones 4–5', value: Math.round(summary.hard), target: goals.hard, unit: 'min', step: 5 },
    { key: 'strength', label: 'Strength sessions', value: summary.strength, target: goals.strength, unit: 'sessions', step: 1 },
  ] as const : []
  return (
    <DetailBlock title="Exercise pillars · last 7 days">
      {error ? <p role="alert" className="mt-2 text-body-2-regular text-text-error-primary">{error}</p> : !summary ? <p className="mt-2 text-body-2-regular text-text-secondary">Reading workouts…</p> : (
        <div className="mt-3 flex flex-col gap-4">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-col gap-2">
              <p className="flex justify-between gap-2 text-body-2-medium text-text-primary"><span>{row.label}</span><span>{row.key !== 'strength' && (!heartAllowed || (summary.workouts > 0 && summary.measured === 0)) ? `Unavailable · goal ${row.target} ${row.unit}` : `${row.value} / ${row.target} ${row.unit}`}</span></p>
              {(row.key === 'strength' || (heartAllowed && (summary.workouts === 0 || summary.measured > 0))) && <HMeter label={`${row.label}: ${row.value} of ${row.target} ${row.unit}`} fraction={row.value / row.target} />}
            </div>
          ))}
          <p className="text-caption-1-regular text-text-secondary">
            {summary.workouts === 0 ? 'No workouts recorded this week.' : `${summary.measured} of ${summary.workouts} workouts have heart-rate zone data.`} {summary.measured < summary.workouts && 'Missing zones are not counted. '}{summary.workouts >= 100 && 'Only the latest 100 workouts were read.'}
          </p>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-3">
        <h5 className="text-body-2-semibold text-text-primary">Log today’s movement</h5>
        <div className="grid grid-cols-2 gap-2">
          {(['mobility', 'balance'] as const).map((pillar) => {
            const Icon = done[pillar] ? RiCheckLine : RiAddLine
            return (
              <Button key={pillar} variant={done[pillar] ? 'primary' : 'outline'} aria-pressed={done[pillar]} onClick={() => toggle(pillar)}
                className="min-h-12 rounded-xl border-border-button-default px-2 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <Icon aria-hidden="true" className="size-4 shrink-0" />{pillar === 'mobility' ? 'Mobility' : 'Balance'}
              </Button>
            )
          })}
        </div>
        {summary && !error && !unavailable && <GoalEditor title="Edit weekly goals" goals={rows.map((row) => ({
          ...row, value: row.target, min: 1, max: 1000, change: (by) => changeGoal(row.key, by),
        }))} />}
      </div>
      {(unavailable || logError) && <p role="alert" className="mt-2 text-caption-1-regular text-text-error-primary">{logError || 'Could not read movement check-ins.'}</p>}
    </DetailBlock>
  )
}
