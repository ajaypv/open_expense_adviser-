/**
 * Recovery comparison card modeled on the user's reference screenshot:
 * single sleek card with diamond notch, 4 rows (HRV, Resting HR, Respiratory Rate, Sleep Performance)
 * comparing Today vs baseline with directional triangles, plus "Today vs. last 30 days" footer.
 */
import { RiHeartLine, RiLungsLine, RiMoonLine, RiPulseLine } from '@remixicon/react'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET } from '../../../data/insights'
import { fmtVital, vitals } from '../../../data/vitals'

interface RowItem {
  id: string
  label: string
  Icon: typeof RiPulseLine
  today: string
  baseline: string | null
  /** Direction arrow: up/down, and whether the direction is favorable (green) or unfavorable (amber). */
  dir: 'up' | 'down' | null
  good: boolean
}

function calcDir(todayVal: number, mid: number | null, digits: number): 'up' | 'down' | null {
  if (mid === null) return null
  const scale = 10 ** digits
  const roundedToday = Math.round(todayVal * scale) / scale
  const roundedMid = Math.round(mid * scale) / scale
  if (roundedToday === roundedMid) return null
  return roundedToday > roundedMid ? 'up' : 'down'
}

export function RecoveryBreakdown({ data }: { data: AppData }) {
  const list = vitals(data)
  const hrv = list.find((v) => v.id === 'hrv')
  const rhr = list.find((v) => v.id === 'resting')
  const resp = list.find((v) => v.id === 'breathing')
  const sleepInsight = data.insights?.sleep
  const sleepTrend = data.insights?.trends.sleep.filter((v): v is number => v !== null) ?? []
  const sleepAvgPct = sleepTrend.length
    ? Math.min(100, Math.round((sleepTrend.reduce((a, b) => a + b, 0) / sleepTrend.length / SLEEP_TARGET) * 100))
    : null

  const rows: RowItem[] = []

  if (hrv) {
    const mid = hrv.range ? (hrv.range.lo + hrv.range.hi) / 2 : null
    const dir = calcDir(hrv.value, mid, hrv.digits)
    rows.push({
      id: 'hrv',
      label: 'Heart rate variability',
      Icon: RiPulseLine,
      today: `${fmtVital(hrv.value, hrv.digits)} ms`,
      baseline: mid !== null ? `avg ${fmtVital(mid, hrv.digits)}` : null,
      dir,
      good: dir === 'up',
    })
  }

  if (rhr) {
    const mid = rhr.range ? (rhr.range.lo + rhr.range.hi) / 2 : null
    const dir = calcDir(rhr.value, mid, rhr.digits)
    rows.push({
      id: 'rhr',
      label: 'Resting heart rate',
      Icon: RiHeartLine,
      today: `${fmtVital(rhr.value, rhr.digits)} bpm`,
      baseline: mid !== null ? `avg ${fmtVital(mid, rhr.digits)}` : null,
      dir,
      good: dir === 'down', // Lower RHR is favorable
    })
  }

  if (resp) {
    const mid = resp.range ? (resp.range.lo + resp.range.hi) / 2 : null
    const dir = calcDir(resp.value, mid, resp.digits)
    rows.push({
      id: 'resp',
      label: 'Respiratory rate',
      Icon: RiLungsLine,
      today: `${fmtVital(resp.value, resp.digits)} rpm`,
      baseline: mid !== null ? `avg ${fmtVital(mid, resp.digits)}` : null,
      dir,
      good: resp.status === 'within',
    })
  }

  if (sleepInsight) {
    const dir = calcDir(sleepInsight.score, sleepAvgPct, 0)
    rows.push({
      id: 'sleep',
      label: 'Sleep performance',
      Icon: RiMoonLine,
      today: `${sleepInsight.score}%`,
      baseline: sleepAvgPct !== null ? `avg ${sleepAvgPct}%` : null,
      dir,
      good: dir === 'up',
    })
  }

  if (!rows.length) return null

  return (
    <div className="relative pt-2">
      {/* Subtle diamond notch pointing up to the Recovery gauge */}
      <span
        aria-hidden="true"
        className="absolute top-0.5 left-1/2 z-10 size-3 -translate-x-1/2 rotate-45 border-t border-l border-border-button-default"
        style={{ backgroundColor: 'var(--health-reference-card, var(--surface))' }}
      />

      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-2">
        <CardContent className="flex flex-col px-4">
          {rows.map((row, idx) => {
            const Icon = row.Icon
            const arrowColor = row.good ? '#10B981' : '#F59E0B'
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
                      {row.baseline && (
                        <span className="tabular-nums text-caption-2-regular text-text-secondary">
                          {row.baseline}
                        </span>
                      )}
                    </div>
                    <span
                      aria-hidden="true"
                      className="w-3 text-center text-[10px] leading-none"
                      style={{ color: row.dir ? arrowColor : 'var(--ink-2)' }}
                    >
                      {row.dir === 'up' ? '▲' : row.dir === 'down' ? '▼' : '—'}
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
                <strong className="text-text-primary">Today</strong> vs. 30-day baseline
              </span>
            </span>
            <span className="text-[10px] text-[#10B981]">Green = favorable</span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
