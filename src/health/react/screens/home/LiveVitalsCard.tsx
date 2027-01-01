/**
 * Compact Home card showing key real-time wearable vitals (HR, RHR, HRV, SpO2)
 * pulled from Health Connect. Tapping opens Vitals directly on the Live view.
 */
import { RiArrowRightSLine, RiPulseLine } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import type { Vital } from '../../../data/vitals'
import { fmtVital, vitals } from '../../../data/vitals'
import { useHealthUi } from '../../HealthUi'
import { openVitalsOn } from '../VitalsMonitor'

function toneHex(tone: Vital['tone'] | 'live'): string {
  if (tone === 'warn') return '#F59E0B'
  if (tone === 'good' || tone === 'live') return '#10B981'
  return '#94A3B8'
}

function statusLabel(v: Vital | undefined): string {
  if (!v?.status) return 'Latest'
  if (v.status === 'within') return 'In range'
  if (v.status === 'above') return v.tone === 'good' ? 'Above avg' : 'Elevated'
  return v.tone === 'good' ? 'Below avg' : 'Low'
}

/** Positions a dot along a padded track where the middle 25%–75% band represents the personal usual range. */
function rangeDotPct(v: Vital | undefined): number | null {
  if (!v?.range) return null
  const span = Math.max(0.01, v.range.hi - v.range.lo)
  const pad = span * 0.5
  const min = v.range.lo - pad
  const max = v.range.hi + pad
  return Math.min(96, Math.max(4, ((v.value - min) / (max - min)) * 100))
}

export function LiveVitalsCard({ data }: { data: AppData }) {
  const { setTab } = useHealthUi()
  const list = vitals(data)
  const hr = data.byId.get('heartRate')?.latest?.value
  const rhr = list.find((v) => v.id === 'resting')
  const hrv = list.find((v) => v.id === 'hrv')
  const spo2 = list.find((v) => v.id === 'spo2')
  const withinCount = list.filter((v) => v.status === 'within' || v.tone === 'good').length
  const allGood = list.length > 0 && withinCount === list.length

  if (!list.length && typeof hr !== 'number') return null

  const openFull = () => {
    haptics.select()
    openVitalsOn('live')
    setTab('vitals')
  }

  const tiles: {
    label: string
    value: string
    unit: string
    status: string
    color: string
    dotPct: number | null
    rangeText: string
  }[] = [
    {
      label: 'HR',
      value: typeof hr === 'number' ? String(Math.round(hr)) : '–',
      unit: 'bpm',
      status: typeof hr === 'number' ? 'Live' : '–',
      color: typeof hr === 'number' ? '#10B981' : '#94A3B8',
      dotPct: typeof hr === 'number' ? Math.min(96, Math.max(4, ((hr - 40) / 80) * 100)) : null,
      rangeText: typeof hr === 'number' ? '40–120 resting/active' : 'No reading',
    },
    {
      label: 'RHR',
      value: rhr ? fmtVital(rhr.value, 0) : '–',
      unit: 'bpm',
      status: statusLabel(rhr),
      color: toneHex(rhr?.tone ?? 'muted'),
      dotPct: rangeDotPct(rhr),
      rangeText: rhr?.range ? `Usual ${fmtVital(rhr.range.lo, 0)}–${fmtVital(rhr.range.hi, 0)}` : 'Calibrating',
    },
    {
      label: 'HRV',
      value: hrv ? fmtVital(hrv.value, 0) : '–',
      unit: 'ms',
      status: statusLabel(hrv),
      color: toneHex(hrv?.tone ?? 'muted'),
      dotPct: rangeDotPct(hrv),
      rangeText: hrv?.range ? `Usual ${fmtVital(hrv.range.lo, 0)}–${fmtVital(hrv.range.hi, 0)}` : 'Calibrating',
    },
    {
      label: 'SpO₂',
      value: spo2 ? fmtVital(spo2.value, 0) : '–',
      unit: '%',
      status: spo2?.status === 'within' ? 'Optimal' : statusLabel(spo2),
      color: toneHex(spo2?.tone ?? 'muted'),
      dotPct: rangeDotPct(spo2),
      rangeText: spo2?.range ? `Usual ${fmtVital(spo2.range.lo, 0)}–${fmtVital(spo2.range.hi, 0)}%` : 'Calibrating',
    },
  ]

  return (
    <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-5 transition active:scale-[0.99]">
      <button
        type="button"
        onClick={openFull}
        className="w-full text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        aria-label="Open Live Vitals in Vitals"
      >
        <CardHeader className="items-center gap-2 px-5 pb-4">
          <CardTitle className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">
            <RiPulseLine aria-hidden="true" className="size-4 text-[#10B981]" />
            Live vitals
            <span className="relative flex size-2" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
            </span>
          </CardTitle>
          <CardAction className="flex items-center gap-1.5">
            {list.length > 0 && (
              <Badge
                variant="secondary"
                className="tabular-nums rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
                style={{
                  color: allGood ? '#10B981' : '#F59E0B',
                  backgroundColor: allGood ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                }}
              >
                {withinCount}/{list.length} in range
              </Badge>
            )}
            <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
          </CardAction>
        </CardHeader>

        <CardContent className="px-5">
          <div className="grid grid-cols-2 gap-2.5">
            {tiles.map((t) => (
              <div
                key={t.label}
                className="flex min-w-0 flex-col gap-2 rounded-2xl bg-background-secondary-default/60 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[10px] font-bold uppercase tracking-[0.08em] text-text-secondary">
                    {t.label}
                  </span>
                  <span
                    className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold"
                    style={{ color: t.color }}
                  >
                    <i aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: t.color }} />
                    {t.status}
                  </span>
                </div>

                <div className="flex items-baseline gap-1 tabular-nums">
                  <span className="text-[20px] font-bold leading-none tracking-tight text-text-primary">
                    {t.value}
                  </span>
                  <span className="text-[11px] font-medium text-text-secondary">{t.unit}</span>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="relative h-1.5 w-full rounded-full bg-ink/10">
                    {t.dotPct !== null && (
                      <>
                        {t.label !== 'HR' && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 rounded-full bg-ink/20"
                            style={{ left: '25%', right: '25%' }}
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
                          style={{ left: `${t.dotPct}%`, backgroundColor: t.color }}
                        />
                      </>
                    )}
                  </div>
                  <span className="tabular-nums truncate text-[10px] text-text-secondary">{t.rangeText}</span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </button>
    </Card>
  )
}
