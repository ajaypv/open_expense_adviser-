import { RiMoonLine, RiRidingLine, RiRunLine } from '@remixicon/react'
import type { AppData } from '../../data/health'

export function RecordedSessionMarkers({ data, from, to, clockHours = false }: { data: Pick<AppData, 'sleep' | 'workouts'>; from: number; to: number; clockHours?: boolean }) {
  const windows = [
    ...data.sleep.map((night) => ({ id: `sleep-${night.start}`, start: new Date(night.start).getTime(), end: new Date(night.end).getTime(), Icon: RiMoonLine })),
    ...data.workouts.map((workout) => ({ id: `workout-${workout.startDate}-${workout.workoutType}`, start: new Date(workout.startDate).getTime(), end: new Date(workout.endDate).getTime(), Icon: workout.workoutType.toLowerCase().includes('cycl') ? RiRidingLine : RiRunLine })),
  ].filter((window) => window.start < to && window.end > from)
  const position = (at: number) => {
    if (at <= from) return 0
    if (at >= to) return 100
    if (!clockHours) return (at - from) / (to - from) * 100
    // Heart's source is indexed by local clock hour; Stress uses elapsed-time buckets.
    const date = new Date(at)
    return (date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60) / 1440 * 100
  }
  return (
    <div aria-hidden="true" className="health-timeline-events relative h-6">
      {windows.map((window) => <window.Icon key={window.id} className="absolute top-0 size-4 -translate-x-1/2 text-text-secondary" style={{ left: `${(position(Math.max(from, window.start)) + position(Math.min(to, window.end))) / 2}%` }} />)}
    </div>
  )
}
