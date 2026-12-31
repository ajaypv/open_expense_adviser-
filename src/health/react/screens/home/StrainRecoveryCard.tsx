/**
 * STRAIN & RECOVERY 7-day trend card built with shadcn/ui (Card, Alert),
 * beUI (Button), and the repo's interactive LineChart.
 * Uses real daily steps/workouts and `data.insights.trends`.
 */
import { useState } from 'react'
import { RiInformationLine } from '@remixicon/react'
import { LineChart, LineChartLegend, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { Button } from '@/components/motion/button/base'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { stepGoal } from '../../../data/walking'
import { stepsOn } from './homeData'

const dateLabel = (date: Date) => `${date.toLocaleDateString([], { weekday: 'short' })}\n${date.getDate()}`

export function StrainRecoveryCard({ data }: { data: AppData }) {
  const [infoOpen, setInfoOpen] = useState(false)
  const trends = data.insights?.trends
  const goal = stepGoal()

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(data.now)
    d.setDate(d.getDate() - (6 - i))
    return d
  })

  const restingBase = trends?.restingBaseline ?? 60
  const points = days.map((date, idx) => {
    const key = dayKey(date)
    const isLast = idx === 6
    const tIdx = trends ? trends.days.indexOf(key) : -1

    let rec: number | null = null
    if (isLast && data.insights?.recovery) {
      rec = data.insights.recovery.score
    } else if (tIdx >= 0 && trends) {
      const sleepMin = trends.sleep[tIdx]
      const rhr = trends.resting[tIdx]
      const parts: number[] = []
      if (sleepMin !== null) parts.push(Math.max(0, Math.min(100, (sleepMin / 450) * 100)))
      if (rhr !== null && restingBase > 30) parts.push(Math.max(0, Math.min(100, 75 + (restingBase - rhr) * 7)))
      if (parts.length) rec = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length)
    }

    let strain: number | null = null
    if (isLast && data.insights?.strain) {
      strain = data.insights.strain.strain
    } else {
      const s = stepsOn(data, date, data.now)
      const wMin = data.workouts.filter((w) => dayKey(w.startDate) === key).reduce((sum, w) => sum + w.duration / 60, 0)
      if (s !== null || wMin > 0) {
        const raw = (s ? (s / Math.max(1000, goal)) * 8.5 : 0) + wMin * 0.14
        strain = Math.round(Math.max(0, Math.min(20.5, raw)) * 10) / 10
      }
    }

    return { date, rec, strain }
  })

  const hasRec = points.some((p) => p.rec !== null)
  const hasStrain = points.some((p) => p.strain !== null)
  if (!hasRec && !hasStrain) return null

  const categories = points.map((p) => dateLabel(p.date))

  return (
    <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4">
      <CardHeader className="gap-1 px-4 pb-3">
        <CardTitle className="text-xs font-bold uppercase tracking-widest text-text-primary">
          Strain &amp; recovery
        </CardTitle>
        <CardAction>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setInfoOpen((v) => !v)}
            aria-expanded={infoOpen}
            aria-label="About Strain and Recovery chart"
            className="size-8 rounded-full text-text-secondary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <RiInformationLine aria-hidden="true" />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3 px-4">
        {infoOpen && (
          <Alert>
            <AlertDescription className="text-caption-1-regular text-text-secondary">
              7-day balance between daily Recovery (%) and Strain (scaled 0–100 alongside Recovery). Missing days remain gaps.
            </AlertDescription>
          </Alert>
        )}

        <div data-no-pager className="touch-pan-y">
          <LineChart
            categories={categories}
            series={[
              ...(hasRec
                ? [{ id: 'recovery', name: 'Recovery %', color: 'var(--health-recovery)', values: points.map((p) => p.rec), formatValue: (v: number) => `${Math.round(v)}%` }]
                : []),
              ...(hasStrain
                ? [{ id: 'strain', name: 'Strain (0–21)', color: 'var(--health-strain)', values: points.map((p) => (p.strain !== null ? Math.round((p.strain / 21) * 100) : null)), formatValue: (v: number) => `${((v / 100) * 21).toFixed(1)}` }]
                : []),
            ]}
            curve="linear"
            formatValue={(v) => `${Math.round(v)}`}
            label="7-day strain and recovery trend"
          >
            <LineChartPlot height={180} showGrid showValueAxis={false} showPointValues fadeEdges={false} />
            <LineChartLegend />
            <LineChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg">
              {({ category, index }) => {
                const pt = points[index]
                const dayTitle = category.replace('\n', ' ')
                return (
                  <div className="flex min-w-36 flex-col gap-1.5 whitespace-nowrap">
                    <span className="text-[11px] font-semibold text-ink-2">{dayTitle}</span>
                    {hasRec && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: 'var(--health-recovery)' }}
                          />
                          Recovery
                        </span>
                        <span className="tabular-nums text-xs font-bold text-ink">
                          {pt?.rec !== null && pt?.rec !== undefined ? `${pt.rec}%` : '–'}
                        </span>
                      </div>
                    )}
                    {hasStrain && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: 'var(--health-strain)' }}
                          />
                          Strain
                        </span>
                        <span className="tabular-nums text-xs font-bold text-ink">
                          {pt?.strain !== null && pt?.strain !== undefined ? pt.strain.toFixed(1) : '–'}
                        </span>
                      </div>
                    )}
                  </div>
                )
              }}
            </LineChartTooltip>
          </LineChart>
        </div>
      </CardContent>
    </Card>
  )
}
