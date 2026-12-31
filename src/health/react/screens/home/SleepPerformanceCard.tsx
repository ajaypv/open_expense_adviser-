/**
 * 7-day SLEEP PERFORMANCE card built with shadcn/ui (Card, Badge),
 * beUI (Button), and the repo's interactive BarChart.
 */
import { RiArrowRightSLine } from '@remixicon/react'
import { BarChart, BarChartPlot, BarChartTooltip } from '@/components/charts/bar-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { useHealthUi } from '../../HealthUi'

const dateLabel = (day: string) => {
  const d = new Date(`${day}T12:00:00`)
  return `${d.toLocaleDateString([], { weekday: 'short' })}\n${d.getDate()}`
}

export function SleepPerformanceCard({ data }: { data: AppData }) {
  const { setTab } = useHealthUi()
  const trends = data.insights?.trends
  if (!trends) return null

  const days = trends.days.slice(-7)
  const sleep = trends.sleep.slice(-7)
  const values = sleep.map((mins) => (mins !== null ? Math.min(100, Math.round((mins / SLEEP_TARGET) * 100)) : null))
  const valid = values.filter((v): v is number => v !== null)
  if (!valid.length) return null
  const avg = Math.round(valid.reduce((a, b) => a + b, 0) / valid.length)

  return (
    <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4">
      <CardHeader className="gap-1 px-4 pb-3">
        <CardTitle className="flex min-w-0 items-center">
          <Button
            variant="ghost"
            onClick={() => {
              haptics.select()
              setTab('sleep')
            }}
            className="h-auto min-h-8 gap-1 px-0 text-xs font-bold uppercase tracking-widest text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            Sleep performance
            <RiArrowRightSLine data-icon="inline-end" aria-hidden="true" className="text-text-secondary rtl:rotate-180" />
          </Button>
        </CardTitle>
        <CardAction>
          <Badge variant="secondary" className="tabular-nums font-semibold">
            {avg}% avg
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="px-4">
        <div data-no-pager className="touch-pan-y">
          <BarChart
            categories={days.map(dateLabel)}
            series={[
              {
                id: 'sleep',
                name: 'Sleep performance',
                color: 'var(--health-sleep)',
                values,
              },
            ]}
            max={100}
            formatValue={(v) => `${Math.round(v)}%`}
            label="Sleep performance for the last seven days"
          >
            <BarChartPlot height={180} showGrid showValueAxis={false} showValues barSize={18} />
            <BarChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg">
              {({ category, index, rows }) => {
                const value = rows[0]?.value
                const mins = sleep[index]
                const dayTitle = category.replace('\n', ' ')
                return (
                  <div className="flex min-w-36 flex-col gap-1 whitespace-nowrap">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold text-ink-2">{dayTitle}</span>
                      <span className="tabular-nums text-xs font-bold text-ink">
                        {value !== null && value !== undefined ? `${Math.round(value)}%` : 'No data'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: 'var(--health-sleep)' }}
                        />
                        Sleep
                      </span>
                      <span className="tabular-nums text-[11px] font-medium text-ink">
                        {mins !== null ? fmtMinutes(mins) : '–'}
                      </span>
                    </div>
                  </div>
                )
              }}
            </BarChartTooltip>
          </BarChart>
        </div>
      </CardContent>
    </Card>
  )
}
