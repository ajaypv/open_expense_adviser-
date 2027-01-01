/**
 * Compact Home Weight card matching the reference screenshot:
 * round purple gauge badge, "Weight" + "The range of healthy", "Ideal weight" on the right,
 * compact trend chart with left value axis, and quick "+ Log" footer.
 */
import { RiAddLine, RiDashboard3Line } from '@remixicon/react'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { connectedHeightCm, myHeight } from '../../../data/profile'
import { weightGoal, weightPoints } from '../../../data/weight'
import { useHealthUi } from '../../HealthUi'
import { useVersion } from '../../kit/useVersion'
import { kgText, r1, short, signed } from './WeightPanel'

export function WeightCard({ data, day }: { data: AppData; day: Date }) {
  useVersion()
  const { openSheet } = useHealthUi()
  const selected = dayKey(day)
  const allPoints = weightPoints(data.insights?.trends.weight).filter((point) => point.day <= selected)
  const recent = allPoints.slice(-7)
  const latest = allPoints[allPoints.length - 1]
  const first = recent[0]
  const delta = latest && first && recent.length > 1 ? latest.kg - first.kg : null

  const heightCm = myHeight() ?? connectedHeightCm(data.byId.get('height')?.latest?.value)
  const heightM = heightCm ? heightCm / 100 : null
  const idealKg = weightGoal() ?? (heightM ? r1(21.8 * heightM * heightM) : null)

  // Dynamic zoomed Y-axis so gradual 1-2 kg shifts show a motivating slope instead of a 0-80 flatline
  const chartDomain: [number, number] | undefined = (() => {
    if (recent.length < 2) return undefined
    const vals = recent.map((p) => p.kg)
    if (idealKg !== null) vals.push(idealKg)
    const min = Math.floor((Math.min(...vals) - 1.2) * 2) / 2
    const max = Math.ceil((Math.max(...vals) + 1.2) * 2) / 2
    return [Math.max(20, min), max]
  })()

  const inHealthyRange = (() => {
    if (!latest || !heightM) return null
    const bmi = latest.kg / (heightM * heightM)
    return bmi >= 18.5 && bmi <= 24.9
  })()

  return (
    <Card
      aria-label="Weight"
      className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4"
    >
      <CardHeader className="px-4 pb-2">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => openSheet('weight', { full: true })}
          className="flex min-w-0 items-center gap-3 rounded-xl text-start outline-none transition active:opacity-80 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background-secondary-default text-text-secondary"
          >
            <RiDashboard3Line className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col leading-tight">
            <CardTitle className="text-body-semibold font-bold text-text-primary">Weight</CardTitle>
            <CardDescription className="mt-0.5 truncate text-caption-1-regular text-text-secondary">
              {inHealthyRange === true
                ? 'The range of healthy'
                : inHealthyRange === false
                  ? 'Outside healthy range'
                  : 'The range of healthy'}
            </CardDescription>
          </div>
        </button>

        {idealKg !== null && (
          <CardAction className="flex flex-col items-end text-end leading-tight">
            <span className="text-caption-2-regular text-text-secondary">Ideal weight</span>
            <span className="tabular-nums mt-0.5 text-title-3-semibold font-bold text-text-primary">
              {Math.round(idealKg)} <span className="text-caption-1-regular font-medium text-text-secondary">kg</span>
            </span>
          </CardAction>
        )}
      </CardHeader>

      <CardContent className="px-4 pt-1">
        {recent.length >= 2 ? (
          <div data-no-pager className="touch-pan-y">
            <LineChart
              categories={recent.map((p) => short(p.day))}
              series={[
                {
                  id: 'weight',
                  name: 'Weight (kg)',
                  color: 'var(--health-recovery, #10B981)',
                  values: recent.map((p) => p.kg),
                  formatValue: (v) => kgText(v),
                },
              ]}
              domain={chartDomain}
              variant="area"
              curve="linear"
              formatValue={(v) => `${kgText(v)}`}
              label="Recent weight history in kilograms"
            >
              <LineChartPlot
                height={128}
                strokeWidth={2.4}
                showGrid
                showValueAxis={false}
                showPointValues
                fadeEdges={false}
                referenceLine={
                  idealKg !== null
                    ? { value: idealKg, label: `Goal ${Math.round(idealKg)} kg`, color: '#818CF8' }
                    : undefined
                }
              />
              <LineChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg">
                {({ category, index }) => {
                  const pt = recent[index]
                  return (
                    <div className="flex min-w-28 flex-col gap-1 whitespace-nowrap">
                      <span className="text-[11px] font-semibold text-ink-2">{category}</span>
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                          <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: 'var(--h-body, var(--health-strain))' }} />
                          Weight
                        </span>
                        <span className="tabular-nums text-xs font-bold text-ink">
                          {pt ? `${kgText(pt.kg)} kg` : '–'}
                        </span>
                      </div>
                    </div>
                  )
                }}
              </LineChartTooltip>
            </LineChart>
          </div>
        ) : (
          <p className="rounded-xl bg-background-secondary-default px-3 py-3 text-caption-1-regular text-text-secondary">
            {latest ? 'Log another weight reading to see your trend chart.' : 'Log your weight to start tracking your trend.'}
          </p>
        )}
      </CardContent>

      <Separator className="my-3" />

      <CardFooter className="flex items-center justify-between gap-3 px-4">
        <div className="flex min-w-0 flex-wrap items-baseline gap-2">
          <span className="tabular-nums text-body-semibold font-bold text-text-primary">
            {latest ? `${kgText(latest.kg)} kg` : 'No reading'}
          </span>
          {latest && (
            <span className="text-caption-2-regular text-text-secondary">
              {latest.day === selected ? 'Today' : short(latest.day)}
            </span>
          )}
          {delta !== null && (
            <Badge variant="secondary" className="tabular-nums">
              {signed(delta)}
            </Badge>
          )}
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => openSheet('weight', { full: false })}
          className="shrink-0 rounded-full"
        >
          <RiAddLine data-icon="inline-start" aria-hidden="true" />
          Log
        </Button>
      </CardFooter>
    </Card>
  )
}
