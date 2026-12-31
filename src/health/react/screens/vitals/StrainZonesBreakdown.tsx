/**
 * Strain comparison card modeled on the user's reference screenshot:
 * single sleek card with diamond notch, 4 rows (HR Zones 1-3, HR Zones 4-5, Strength Time, Steps)
 * comparing Today vs baseline/goal with directional triangles, plus date legend footer.
 */
import { RiFootprintLine, RiHeartPulseLine, RiRunLine } from '@remixicon/react'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { stepGoal } from '../../../data/walking'
import { stepsOn } from '../home/homeData'

const fmtHM = (minutes: number) => {
  const total = Math.max(0, Math.round(minutes))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const dateStr = (d: Date) => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })

const isStrengthType = (type: string) => {
  const t = type.toLowerCase()
  return t.includes('strength') || t.includes('weight') || t.includes('pushup') || t.includes('calisthen')
}

export function StrainZonesBreakdown({ data }: { data: AppData }) {
  const today = dayKey(data.now)
  const todayWorkouts = data.workouts.filter((w) => dayKey(w.startDate) === today)

  let z13 = 0
  let z45 = 0
  let strengthMin = 0

  for (const w of todayWorkouts) {
    if (isStrengthType(w.workoutType)) strengthMin += w.duration / 60
    const det = data.insights?.workouts.get(w.startDate)
    if (!det) continue
    z13 += (det.zoneMinutes[0] ?? 0) + (det.zoneMinutes[1] ?? 0) + (det.zoneMinutes[2] ?? 0)
    z45 += (det.zoneMinutes[3] ?? 0) + (det.zoneMinutes[4] ?? 0)
  }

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

  const rows = [
    {
      id: 'z13',
      label: 'Heart rate zones 1–3',
      Icon: RiHeartPulseLine,
      today: fmtHM(z13),
      baseline: fmtHM(avgZ13),
      up: z13 >= avgZ13,
    },
    {
      id: 'z45',
      label: 'Heart rate zones 4–5',
      Icon: RiHeartPulseLine,
      today: fmtHM(z45),
      baseline: fmtHM(avgZ45),
      up: z45 >= avgZ45,
    },
    {
      id: 'strength',
      label: 'Strength activity time',
      Icon: RiRunLine,
      today: fmtHM(strengthMin),
      baseline: fmtHM(avgStrength),
      up: strengthMin >= avgStrength,
    },
    {
      id: 'steps',
      label: 'Steps',
      Icon: RiFootprintLine,
      today: Math.round(steps).toLocaleString(),
      baseline: goal.toLocaleString(),
      up: steps >= goal,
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
          {rows.map((row, idx) => {
            const Icon = row.Icon
            const arrowColor = row.up ? 'var(--health-recovery, #2E947F)' : 'var(--h-nutrition, #E07A2E)'
            return (
              <div key={row.id}>
                {idx > 0 && <Separator />}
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
                      style={{ color: arrowColor }}
                    >
                      {row.up ? '▲' : '▼'}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}

          <div className="mt-1 mb-2 flex items-center gap-2 rounded-xl bg-background-secondary-default px-3 py-2 text-caption-2-regular text-text-secondary">
            <span className="flex items-center gap-0.5 text-[9px] leading-none" aria-hidden="true">
              <span style={{ color: 'var(--health-recovery, #2E947F)' }}>▲</span>
              <span style={{ color: 'var(--h-nutrition, #E07A2E)' }}>▼</span>
            </span>
            <span>
              <strong className="text-text-primary">{dateStr(data.now)}</strong> vs. last 30 days
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
