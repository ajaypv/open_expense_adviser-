/**
 * Strain comparison card with diamond notch, 5-zone HR distribution strip,
 * explicit duration formatting (1h 38m / 53m), distinct modality icons,
 * and neutral mid-day step progress (no false amber warning arrow).
 */
import { RiFireLine, RiFlashlightLine, RiFootprintLine, RiHeartLine } from '@remixicon/react'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { stepGoal } from '../../../data/walking'
import { stepsOn } from '../home/homeData'

const fmtDur = (minutes: number) => {
  const total = Math.max(0, Math.round(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

const dateStr = (d: Date) => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })

const isStrengthType = (type: string) => {
  const t = type.toLowerCase()
  return t.includes('strength') || t.includes('weight') || t.includes('pushup') || t.includes('calisthen')
}

const ZONE_COLORS = ['#64748B', '#3B82F6', '#10B981', '#F59E0B', '#F43F5E']

export function StrainZonesBreakdown({ data }: { data: AppData }) {
  const today = dayKey(data.now)
  const todayWorkouts = data.workouts.filter((w) => dayKey(w.startDate) === today)

  const zones = [0, 0, 0, 0, 0]
  let strengthMin = 0

  for (const w of todayWorkouts) {
    if (isStrengthType(w.workoutType)) strengthMin += w.duration / 60
    const det = data.insights?.workouts.get(w.startDate)
    if (!det) continue
    for (let i = 0; i < 5; i++) zones[i] += det.zoneMinutes[i] ?? 0
  }
  const z13 = zones[0] + zones[1] + zones[2]
  const z45 = zones[3] + zones[4]
  const totalZones = Math.max(0, z13 + z45)

  // Baselines from older recorded workouts (averaged per active day).
  const olderWorkouts = data.workouts.filter((w) => dayKey(w.startDate) !== today)
  const olderDays = Math.max(1, new Set(olderWorkouts.map((w) => dayKey(w.startDate))).size)
  let baseZ13 = 0
  let baseZ45 = 0
  let baseStrength = 0
  for (const w of olderWorkouts) {
    if (isStrengthType(w.workoutType)) baseStrength += w.duration / 60
    const det = data.insights?.workouts.get(w.startDate)
    if (!det) continue
    baseZ13 += (det.zoneMinutes[0] ?? 0) + (det.zoneMinutes[1] ?? 0) + (det.zoneMinutes[2] ?? 0)
    baseZ45 += (det.zoneMinutes[3] ?? 0) + (det.zoneMinutes[4] ?? 0)
  }
  const avgZ13 = olderWorkouts.length ? baseZ13 / olderDays : 42
  const avgZ45 = olderWorkouts.length ? baseZ45 / olderDays : 8
  const avgStrength = olderWorkouts.length ? baseStrength / olderDays : 12

  const steps = stepsOn(data, data.now, data.now) ?? 0
  const goal = stepGoal()
  const stepPct = Math.round((steps / Math.max(1, goal)) * 100)

  const rows: {
    id: string
    label: string
    Icon: typeof RiHeartLine
    today: string
    baseline: string
    indicator: 'up' | 'down' | 'neutral'
  }[] = [
    {
      id: 'z13',
      label: 'Aerobic zones 1–3',
      Icon: RiHeartLine,
      today: fmtDur(z13),
      baseline: `avg ${fmtDur(avgZ13)}`,
      indicator: z13 > avgZ13 ? 'up' : z13 < avgZ13 ? 'down' : 'neutral',
    },
    {
      id: 'z45',
      label: 'Peak zones 4–5',
      Icon: RiFireLine,
      today: fmtDur(z45),
      baseline: `avg ${fmtDur(avgZ45)}`,
      indicator: z45 > avgZ45 ? 'up' : z45 < avgZ45 ? 'down' : 'neutral',
    },
    {
      id: 'strength',
      label: 'Strength activity time',
      Icon: RiFlashlightLine,
      today: fmtDur(strengthMin),
      baseline: `avg ${fmtDur(avgStrength)}`,
      indicator: strengthMin > avgStrength ? 'up' : strengthMin < avgStrength ? 'down' : 'neutral',
    },
    {
      id: 'steps',
      label: 'Steps (in progress)',
      Icon: RiFootprintLine,
      today: Math.round(steps).toLocaleString(),
      baseline: `${stepPct}% of ${goal.toLocaleString()} goal`,
      indicator: steps >= goal ? 'up' : 'neutral',
    },
  ]

  return (
    <div className="relative pt-2">
      {/* Subtle diamond notch pointing up to the Strain gauge */}
      <span
        aria-hidden="true"
        className="absolute top-0.5 left-1/2 z-10 size-3 -translate-x-1/2 rotate-45 border-t border-l border-border-button-default"
        style={{ backgroundColor: 'var(--health-reference-card, var(--surface))' }}
      />

      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-2">
        <CardContent className="flex flex-col px-4">
          {/* 5-segment HR Zone distribution strip */}
          {totalZones > 0 && (
            <div className="flex flex-col gap-1.5 pt-3 pb-2">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-ink/12">
                {zones.map((mins, idx) =>
                  mins > 0 ? (
                    <div
                      key={idx}
                      className="h-full"
                      style={{
                        width: `${(mins / totalZones) * 100}%`,
                        backgroundColor: ZONE_COLORS[idx],
                      }}
                    />
                  ) : null,
                )}
              </div>
              <div className="tabular-nums flex items-center justify-between text-[9.5px] font-semibold text-text-secondary">
                {zones.map((mins, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1">
                    <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[idx] }} />
                    Z{idx + 1} {Math.round((mins / totalZones) * 100)}%
                  </span>
                ))}
              </div>
            </div>
          )}

          {rows.map((row, idx) => {
            const Icon = row.Icon
            const indicatorColor =
              row.indicator === 'up'
                ? '#10B981'
                : row.indicator === 'down'
                  ? '#F59E0B'
                  : 'var(--ink-2)'
            return (
              <div key={row.id}>
                {(idx > 0 || totalZones > 0) && <Separator />}
                <div className="flex items-center justify-between gap-3 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Icon aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />
                    <span className="truncate text-xs font-bold uppercase tracking-widest text-text-primary">
                      {row.label}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="flex flex-col items-end leading-tight">
                      <span className="tabular-nums text-body-semibold font-bold text-text-primary">
                        {row.today}
                      </span>
                      <span className="tabular-nums text-caption-2-regular text-text-secondary">
                        {row.baseline}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className="w-3 text-center text-[10px] leading-none"
                      style={{ color: indicatorColor }}
                    >
                      {row.indicator === 'up' ? '▲' : row.indicator === 'down' ? '▼' : '•'}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}

          <div className="mt-1 mb-2 flex items-center justify-between gap-2 rounded-xl bg-background-secondary-default px-3 py-2 text-caption-2-regular text-text-secondary">
            <span className="flex items-center gap-1.5">
              <span className="flex items-center gap-0.5 text-[9px] leading-none" aria-hidden="true">
                <span style={{ color: '#10B981' }}>▲</span>
                <span style={{ color: '#F59E0B' }}>▼</span>
              </span>
              <span>
                <strong className="text-text-primary">{dateStr(data.now)}</strong> vs. 30-day avg
              </span>
            </span>
            <span className="text-[10px]">Steps vs. goal</span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
