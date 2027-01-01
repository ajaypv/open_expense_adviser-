import { RiMoonLine, RiRidingLine, RiRunLine } from '@remixicon/react'
import { useElementWidth } from '@/components/charts/xy/use-width'
import type { AppData } from '../../data/health'

export function RecordedSessionMarkers({ data, from, to, clockHours = false }: { data: Pick<AppData, 'sleep' | 'workouts'>; from: number; to: number; clockHours?: boolean }) {
  const { ref, width } = useElementWidth<HTMLDivElement>()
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
  const markers = windows.map(({ start, end, Icon }) => ({
    Icon, x: (position(start) + position(end)) * width / 200,
  })).sort((a, b) => a.x - b.x)
  const lastByType = new Map<typeof RiMoonLine, number>()
  const lanes: number[] = []
  const visible = markers.flatMap(({ Icon, x }) => {
    if (!width || x - (lastByType.get(Icon) ?? -Infinity) < 24) return []
    lastByType.set(Icon, x)
    const free = lanes.findIndex(last => x - last >= 24)
    const lane = free < 0 ? lanes.length : free
    lanes[lane] = x
    return [{ Icon, x, lane }]
  })
  return (
    <div ref={ref} aria-hidden="true" className="health-timeline-events relative min-h-6" style={{ height: lanes.length * 24 }}>
      {visible.map(({ Icon, x, lane }) => <Icon key={`${lane}-${x}`} className="absolute size-4 -translate-x-1/2 text-foreground-icon-secondary" style={{ left: x, bottom: lane * 24 }} />)}
    </div>
  )
}
