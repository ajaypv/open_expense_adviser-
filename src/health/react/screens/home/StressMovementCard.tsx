/**
 * STRESS & MOVEMENT card built with shadcn/ui (Card, Badge, Progress, Separator),
 * beUI (Button), and the repo's interactive LineChart.
 * Uses real hourly stress estimates (`data.stress`) and daily steps (`data.byId.get('steps')`).
 */
import { useState } from 'react'
import { RiArrowRightSLine } from '@remixicon/react'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { haptics } from '../../../core/haptics'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { stepGoal } from '../../../data/walking'
import { useVersion } from '../../kit/useVersion'
import { stepsOn } from './homeData'
import { MonitorPages } from './MonitorPages'

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

type Zone = 'LOW' | 'MEDIUM' | 'HIGH'
const toScale = (score: number) => Math.max(0, Math.min(3, Math.round(((score / 100) * 3) * 10) / 10))
const zoneOf = (v: number): Zone => (v < 1.0 ? 'LOW' : v < 2.0 ? 'MEDIUM' : 'HIGH')
const ZONE_VAR: Record<Zone, string> = {
  LOW: 'var(--health-strain)',
  MEDIUM: 'var(--health-recovery)',
  HIGH: 'var(--health-sleep)',
}

function fmtHours(count: number) {
  const h = Math.floor(count)
  const m = Math.round((count - h) * 60)
  return `${h}:${String(m).padStart(2, '0')}`
}

export function StressMovementCard({ data }: { data: AppData }) {
  useVersion()
  const [open, setOpen] = useState(false)

  const today = dayKey(data.now)
  const allToday = (data.stress?.hours ?? []).filter((h) => dayKey(h.start) === today)
  const scored = allToday.filter((h) => h.score !== null)
  const latestHour = scored[scored.length - 1]
  const currentScore = latestHour ? toScale(latestHour.score as number) : data.stress?.now ? toScale(data.stress.now.score) : null
  const currentAt = latestHour?.start ?? data.stress?.now?.at ?? null
  const currentZone: Zone | null = currentScore !== null ? zoneOf(currentScore) : null

  const steps = stepsOn(data, data.now, data.now)
  const goal = stepGoal()
  const stepPct = steps !== null && goal > 0 ? Math.min(100, Math.round((steps / goal) * 100)) : 0

  let highH = 0
  let medH = 0
  let lowH = 0
  for (const h of scored) {
    const z = zoneOf(toScale(h.score as number))
    if (z === 'HIGH') highH++
    else if (z === 'MEDIUM') medH++
    else lowH++
  }
  const totalH = highH + medH + lowH
  const highPct = totalH ? Math.round((highH / totalH) * 100) : 0
  const medPct = totalH ? Math.round((medH / totalH) * 100) : 0
  const lowPct = totalH ? Math.max(0, 100 - highPct - medPct) : 0

  const categories = allToday.map((h) => clock.format(new Date(h.start)))
  const baseline = data.stress?.baseline ?? 60
  const values = allToday.map((h) => {
    if (h.score !== null) return toScale(h.score)
    const hrDelta = Math.max(0, Math.min(3, ((h.hr - baseline) / Math.max(30, baseline)) * 4))
    return Math.round(hrDelta * 0.65 * 10) / 10
  })

  const zones: { label: Zone; pct: number; hours: number; color: string }[] = [
    { label: 'HIGH', pct: highPct, hours: highH, color: ZONE_VAR.HIGH },
    { label: 'MEDIUM', pct: medPct, hours: medH, color: ZONE_VAR.MEDIUM },
    { label: 'LOW', pct: lowPct, hours: lowH, color: ZONE_VAR.LOW },
  ]

  return (
    <>
      <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4">
        <CardHeader className="gap-1 px-4 pb-3">
          <CardTitle className="flex min-w-0 items-center">
            <Button
              variant="ghost"
              onClick={() => {
                haptics.select()
                setOpen(true)
              }}
              className="h-auto min-h-8 gap-1 px-0 text-xs font-bold uppercase tracking-widest text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              Stress &amp; movement
              <RiArrowRightSLine data-icon="inline-end" aria-hidden="true" className="text-text-secondary rtl:rotate-180" />
            </Button>
          </CardTitle>
          <CardDescription className="text-caption-1-regular text-text-secondary">
            {currentAt ? `Last updated ${clock.format(new Date(currentAt))}` : allToday.length ? 'Waiting for still awake hours' : 'Needs heart rate history'}
          </CardDescription>
          {(currentScore !== null && currentZone) || steps !== null ? (
            <CardAction className="flex items-center gap-1.5">
              {currentScore !== null && currentZone && (
                <Badge variant="secondary" className="tabular-nums font-semibold" style={{ color: ZONE_VAR[currentZone] }}>
                  {currentZone} {currentScore.toFixed(1)}
                </Badge>
              )}
              {steps !== null && (
                <Badge variant="outline" className="tabular-nums">
                  {Math.round(steps).toLocaleString()} steps
                </Badge>
              )}
            </CardAction>
          ) : null}
        </CardHeader>

        <CardContent className="flex flex-col gap-4 px-4">
          {values.length >= 2 ? (
            <div data-no-pager className="touch-pan-y">
              <LineChart
                categories={categories}
                series={[
                  {
                    id: 'stress',
                    name: 'Stress (0–3)',
                    color: currentZone ? ZONE_VAR[currentZone] : 'var(--health-recovery)',
                    values,
                  },
                ]}
                variant="area"
                curve="linear"
                formatValue={(v) => v.toFixed(1)}
                label="Today's hourly stress estimate on a 0 to 3 scale"
              >
                <LineChartPlot height={148} showGrid showValueAxis={false} showPointValues fadeEdges={false} />
                <LineChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg">
                  {({ category, rows }) => {
                    const val = rows[0]?.value
                    const z = val !== null && val !== undefined ? zoneOf(val) : null
                    return (
                      <div className="flex min-w-32 flex-col gap-1 whitespace-nowrap">
                        <span className="text-[11px] font-semibold text-ink-2">{category}</span>
                        <div className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: z ? ZONE_VAR[z] : 'var(--health-recovery)' }}
                            />
                            {z ?? 'Stress'}
                          </span>
                          <span className="tabular-nums text-xs font-bold text-ink">
                            {val !== null && val !== undefined ? val.toFixed(1) : '–'}
                          </span>
                        </div>
                      </div>
                    )
                  }}
                </LineChartTooltip>
              </LineChart>
            </div>
          ) : (
            <p className="rounded-xl bg-background-secondary-default px-3 py-4 text-center text-caption-1-regular text-text-secondary">
              Wear your watch or sync heart rate to see today&apos;s hourly stress curve.
            </p>
          )}

          <div className="flex flex-col gap-2.5">
            {zones.map((z) => (
              <div key={z.label} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <div className="flex items-center gap-2">
                    <span className="tracking-wider text-text-primary">{z.label}</span>
                    <span className="tabular-nums" style={{ color: z.color }}>
                      {z.pct}%
                    </span>
                  </div>
                  <span className="tabular-nums text-text-primary">{fmtHours(z.hours)}</span>
                </div>
                <Progress
                  value={z.pct}
                  aria-label={`${z.label} stress time: ${z.pct}%`}
                  className="hatched-progress h-3 rounded-md [&>[data-slot=progress-indicator]]:rounded-md [&>[data-slot=progress-indicator]]:bg-current"
                  style={{ color: z.color }}
                />
              </div>
            ))}
          </div>
        </CardContent>

        <Separator className="my-4" />

        <CardFooter className="flex items-center justify-between gap-4 px-4">
          <div className="flex flex-col gap-0.5 leading-tight">
            <span className="text-caption-2-medium uppercase tracking-wider text-text-secondary">Steps</span>
            <span className="tabular-nums text-body-semibold text-text-primary">
              {steps !== null ? Math.round(steps).toLocaleString() : '–'}{' '}
              <span className="text-caption-1-regular text-text-secondary">/ {goal.toLocaleString()}</span>
            </span>
          </div>
          <Progress
            value={stepPct}
            aria-label={`Daily steps: ${stepPct}% of goal`}
            className="hatched-progress h-3 max-w-40 flex-1 rounded-md [&>[data-slot=progress-indicator]]:rounded-md [&>[data-slot=progress-indicator]]:bg-current"
            style={{ color: 'var(--health-strain)' }}
          />
        </CardFooter>
      </Card>
      {open && <MonitorPages kind="stress" data={data} onClose={() => setOpen(false)} />}
    </>
  )
}
