/**
 * Upgraded Vitals tab with clean split architecture:
 * - No < back chevron (primary bottom-nav tab): left-aligned Vitals title + right action button
 * - Top segmented switch: [ Live Vitals | Labs & Records ]
 * - Live Vitals: 7D / 30D baseline toggle, live Heart Rate grid LineChart,
 *   2x2 + 1 metric cards with horizontal RangeSlider (min — ● — max),
 *   compact "Next test due" teaser, and Doctor Health Report PDF button
 * - Labs & Records: Checkup Completion Ring, expandable CBC/LFT/KFT/Lipid/Thyroid cards,
 *   and chronological Medical Vault timeline with AI findings & + Add Lab sheet
 *
 * Existing Recovery / Sleep / Strain screens (Heart.tsx, Sleep.tsx, Activity.tsx) are kept untouched.
 */
import { useMemo, useState } from 'react'
import {
  RiAddLine,
  RiArrowRightLine,
  RiCheckLine,
  RiErrorWarningLine,
  RiFileDownloadLine,
  RiFlaskLine,
  RiHeartFill,
  RiPulseLine,
  RiScales3Line,
} from '@remixicon/react'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { haptics } from '../../core/haptics'
import { myAge } from '../../data/profile'
import { fmtVital, vitals, type Vital, type VitalId } from '../../data/vitals'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { BodyCompView } from './vitals/BodyCompView'
import { LabsRecordsView } from './vitals/LabsRecordsView'
import { RangeSlider } from './vitals/RangeSlider'

type VitalsView = 'live' | 'body' | 'labs'
type ScopeDays = '7d' | '30d'

function hourLabel(hour: number) {
  const h = hour % 12 || 12
  return `${h}${hour < 12 ? 'a' : 'p'}`
}

function zoneLabel(bpm: number | null, maxHr: number) {
  if (!bpm || bpm <= 0) return 'Zone 0'
  const pct = bpm / maxHr
  if (pct >= 0.9) return 'Zone 5'
  if (pct >= 0.8) return 'Zone 4'
  if (pct >= 0.7) return 'Zone 3'
  if (pct >= 0.6) return 'Zone 2'
  if (pct >= 0.5) return 'Zone 1'
  return 'Zone 0'
}

function statusMeta(v: Vital | undefined) {
  if (!v) return { text: 'No reading yet', good: null as boolean | null }
  if (!v.range || !v.status) {
    return {
      text: v.left > 0 ? `${v.left} more for range` : 'Building baseline',
      good: null as boolean | null,
    }
  }
  const lo = fmtVital(v.range.lo, v.digits)
  const hi = fmtVital(v.range.hi, v.digits)
  const rangeText = `${lo}–${hi}${v.unit === '%' ? '%' : ''}`
  if (v.status === 'within') return { text: `within ${rangeText}`, good: true }
  return { text: `${v.status} ${rangeText}`, good: v.tone === 'good' }
}

export default function VitalsMonitor() {
  const { data } = useHealth()
  const { setTab, openSheet } = useHealthUi()
  const [view, setView] = useState<VitalsView>('live')
  const [scope, setScope] = useState<ScopeDays>('30d')
  const [addOpen, setAddOpen] = useState(false)

  const list = useMemo(() => (data ? vitals(data) : []), [data])
  const byId = useMemo(() => {
    const map = new Map<VitalId, Vital>()
    for (const v of list) map.set(v.id, v)
    return map
  }, [list])

  const maxHr = useMemo(() => {
    const age = myAge()
    return age ? Math.max(150, 220 - age) : 190
  }, [])

  // Real hourly heart rate readings for today
  const hrSeries = useMemo(() => {
    const hourly = data?.byId.get('heartRate')?.hourly ?? []
    const pts = hourly
      .map((bpm, hour) => ({ hour, bpm }))
      .filter((p): p is { hour: number; bpm: number } => typeof p.bpm === 'number' && Number.isFinite(p.bpm))
    const latestSample = data?.byId.get('heartRate')?.latest?.value
    const latest =
      typeof latestSample === 'number' && Number.isFinite(latestSample)
        ? Math.round(latestSample)
        : pts.length
          ? Math.round(pts[pts.length - 1].bpm)
          : null
    return {
      latest,
      categories: pts.map((p) => hourLabel(p.hour)),
      values: pts.map((p) => Math.round(p.bpm)),
    }
  }, [data])

  const rhr = byId.get('resting')
  const displayBpm = hrSeries.latest ?? (rhr ? Math.round(rhr.value) : null)

  // Real body / skin temperature delta if available in Health Connect
  const skinTemp = useMemo(() => {
    const m = data?.byId.get('bodyTemperature')
    const latest = m?.latest?.value
    if (typeof latest !== 'number' || !Number.isFinite(latest)) return null
    const avg = typeof m?.avg === 'number' && Number.isFinite(m.avg) ? m.avg : latest
    const delta = latest - avg
    return {
      delta: Math.round(delta * 10) / 10,
      within: Math.abs(delta) <= 0.6,
    }
  }, [data])

  const withinCount = list.filter((v) => v.status === 'within' || v.tone === 'good').length

  const metricCards: {
    id: string
    label: string
    value: string
    unit: string
    status: { text: string; good: boolean | null }
    slider?: { value: number; lo: number; hi: number; tone: 'good' | 'warn' | 'muted' }
    onClick: () => void
  }[] = [
    {
      id: 'breathing',
      label: 'RESPIRATORY RATE',
      value: byId.get('breathing') ? fmtVital(byId.get('breathing')!.value, 1) : '–',
      unit: 'rpm',
      status: statusMeta(byId.get('breathing')),
      slider: byId.get('breathing')?.range
        ? {
            value: byId.get('breathing')!.value,
            lo: byId.get('breathing')!.range!.lo,
            hi: byId.get('breathing')!.range!.hi,
            tone: byId.get('breathing')!.tone === 'good' ? 'good' : 'warn',
          }
        : undefined,
      onClick: () => setTab('sleep'),
    },
    {
      id: 'spo2',
      label: 'BLOOD OXYGEN (SPO₂)',
      value: byId.get('spo2') ? fmtVital(byId.get('spo2')!.value, 0) : '–',
      unit: '%',
      status: statusMeta(byId.get('spo2')),
      slider: byId.get('spo2')?.range
        ? {
            value: byId.get('spo2')!.value,
            lo: byId.get('spo2')!.range!.lo,
            hi: byId.get('spo2')!.range!.hi,
            tone: byId.get('spo2')!.tone === 'good' ? 'good' : 'warn',
          }
        : undefined,
      onClick: () => setTab('sleep'),
    },
    {
      id: 'rhr',
      label: 'RHR',
      value: rhr ? fmtVital(rhr.value, 0) : '–',
      unit: 'bpm',
      status: statusMeta(rhr),
      slider: rhr?.range
        ? {
            value: rhr.value,
            lo: rhr.range.lo,
            hi: rhr.range.hi,
            tone: rhr.tone === 'good' ? 'good' : 'warn',
          }
        : undefined,
      onClick: () => setTab('heart'),
    },
    {
      id: 'hrv',
      label: 'HRV',
      value: byId.get('hrv') ? fmtVital(byId.get('hrv')!.value, 0) : '–',
      unit: 'ms',
      status: statusMeta(byId.get('hrv')),
      slider: byId.get('hrv')?.range
        ? {
            value: byId.get('hrv')!.value,
            lo: byId.get('hrv')!.range!.lo,
            hi: byId.get('hrv')!.range!.hi,
            tone: byId.get('hrv')!.tone === 'good' ? 'good' : 'warn',
          }
        : undefined,
      onClick: () => setTab('heart'),
    },
    {
      id: 'skintemp',
      label: 'SKIN TEMP\n(FROM BASELINE)',
      value: skinTemp ? `${skinTemp.delta >= 0 ? '+' : ''}${skinTemp.delta.toFixed(1)}` : '–',
      unit: '°C',
      status: skinTemp
        ? { text: skinTemp.within ? 'near baseline' : 'above baseline', good: skinTemp.within }
        : { text: 'No sensor reading', good: null },
      slider: skinTemp
        ? { value: skinTemp.delta, lo: -0.3, hi: 0.3, tone: skinTemp.within ? 'good' : 'warn' }
        : undefined,
      onClick: () => setTab('heart'),
    },
  ]

  return (
    <div className="health-overview ai-scope flex flex-col gap-3.5" dir="ltr">
      {/* Clean primary-tab header: no back chevron */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-title-2-semibold text-text-primary">Vitals</h1>
          {view === 'live' && list.length > 0 && (
            <Badge
              variant="secondary"
              className="tabular-nums text-[10.5px] font-bold"
              style={{ color: 'var(--health-recovery, #2E947F)' }}
            >
              {withinCount}/{list.length} in range
            </Badge>
          )}
        </div>
        {view === 'labs' ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              haptics.tap()
              setAddOpen(true)
            }}
            className="h-9 rounded-full px-3.5 text-xs font-bold"
          >
            <RiAddLine data-icon="inline-start" aria-hidden="true" />
            Add lab
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            aria-label="Export doctor PDF report"
            onClick={() => {
              haptics.tap()
              openSheet('copy')
            }}
            className="h-9 rounded-full px-3 text-xs font-bold"
          >
            <RiFileDownloadLine data-icon="inline-start" aria-hidden="true" />
            PDF
          </Button>
        )}
      </div>

      {/* Top segmented switcher: Live Vitals | Body Comp | Labs & Vault */}
      <div
        role="tablist"
        aria-label="Vitals section"
        className="grid grid-cols-3 gap-1 rounded-2xl bg-background-secondary-default p-1"
      >
        <Button
          role="tab"
          aria-selected={view === 'live'}
          variant={view === 'live' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => {
            haptics.select()
            setView('live')
          }}
          className="h-9 rounded-xl px-2 text-xs font-bold"
        >
          <RiPulseLine data-icon="inline-start" aria-hidden="true" />
          Live
        </Button>
        <Button
          role="tab"
          aria-selected={view === 'body'}
          variant={view === 'body' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => {
            haptics.select()
            setView('body')
          }}
          className="h-9 rounded-xl px-2 text-xs font-bold"
        >
          <RiScales3Line data-icon="inline-start" aria-hidden="true" />
          Body Comp
        </Button>
        <Button
          role="tab"
          aria-selected={view === 'labs'}
          variant={view === 'labs' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => {
            haptics.select()
            setView('labs')
          }}
          className="h-9 rounded-xl px-2 text-xs font-bold"
        >
          <RiFlaskLine data-icon="inline-start" aria-hidden="true" />
          Labs
        </Button>
      </div>

      {view === 'live' ? (
        <>
          {/* Scope toggle strictly for Live Vitals baseline comparisons */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-secondary">
              Baseline window
            </span>
            <div className="inline-flex rounded-full bg-background-secondary-default p-0.5">
              {(['7d', '30d'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    haptics.tap()
                    setScope(s)
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase transition ${
                    scope === s ? 'bg-surface text-text-primary shadow-sm' : 'text-text-secondary'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Live Heart Rate Grid Chart Card */}
          <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
            <CardContent className="flex flex-col gap-2 px-4">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">
                Heart rate
              </span>
              <div className="flex items-center gap-3">
                <div className="flex w-20 shrink-0 flex-col">
                  <RiHeartFill
                    aria-hidden="true"
                    className="mb-1 size-4"
                    style={{ color: 'var(--health-strain, #2168C1)' }}
                  />
                  <span className="tabular-nums text-[36px] font-bold leading-none text-text-primary">
                    {displayBpm !== null ? displayBpm : '–'}
                  </span>
                  <span className="mt-1 text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                    BPM
                  </span>
                  <span className="mt-1 text-caption-1-medium text-text-primary">
                    {zoneLabel(displayBpm, maxHr)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  {hrSeries.values.length >= 2 ? (
                    <div data-no-pager className="touch-pan-y">
                      <LineChart
                        categories={hrSeries.categories}
                        series={[
                          {
                            id: 'hr',
                            name: 'Heart rate',
                            values: hrSeries.values,
                            color: 'var(--health-strain, #2168C1)',
                          },
                        ]}
                        formatValue={(v) => `${Math.round(v)} bpm`}
                      >
                        <LineChartPlot height={104} showGrid strokeWidth={2.2} />
                        <LineChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg" />
                      </LineChart>
                    </div>
                  ) : (
                    <div className="flex h-[104px] items-center justify-center rounded-2xl border border-dashed border-border-button-default bg-background-secondary-default/40 px-3 text-center text-caption-2-regular text-text-secondary">
                      Waiting for heart rate samples from Health Connect
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 2x2 + 1 Metric Cards Grid with amber border for out-of-range + RangeSlider */}
          <section aria-label="Vital metrics" className="grid grid-cols-2 gap-3">
            {metricCards.map((m) => (
              <Card
                key={m.id}
                className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5 transition active:scale-[0.99]"
                style={
                  m.status.good === false
                    ? { borderColor: 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 55%, transparent)' }
                    : undefined
                }
              >
                <CardContent className="px-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.select()
                      m.onClick()
                    }}
                    className="flex w-full flex-col items-start text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    <span className="whitespace-pre-line text-[10px] font-bold uppercase leading-snug tracking-[0.1em] text-text-secondary">
                      {m.label}
                    </span>
                    <div className="mt-2.5 flex items-baseline gap-1">
                      <span className="tabular-nums text-[28px] font-bold leading-none text-text-primary">
                        {m.value}
                      </span>
                      <span className="text-[13px] font-medium text-text-secondary">{m.unit}</span>
                    </div>
                    {m.slider && (
                      <div className="mt-2.5 w-full">
                        <RangeSlider
                          value={m.slider.value}
                          lo={m.slider.lo}
                          hi={m.slider.hi}
                          tone={m.slider.tone}
                        />
                      </div>
                    )}
                    <Badge
                      variant="secondary"
                      className="mt-2.5 gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
                      style={
                        m.status.good === true
                          ? {
                              color: 'var(--health-recovery, #2E947F)',
                              backgroundColor: 'color-mix(in srgb, var(--health-recovery, #2E947F) 15%, transparent)',
                            }
                          : m.status.good === false
                            ? {
                                color: 'var(--h-nutrition, #E07A2E)',
                                backgroundColor: 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 16%, transparent)',
                              }
                            : undefined
                      }
                    >
                      {m.status.good === true && <RiCheckLine aria-hidden="true" className="size-3" />}
                      {m.status.good === false && <RiErrorWarningLine aria-hidden="true" className="size-3" />}
                      <span>{m.status.text}</span>
                    </Badge>
                  </button>
                </CardContent>
              </Card>
            ))}
          </section>

          {/* Compact Lab Action Needed / Next Test Due Teaser */}
          <Card
            className="health-reference-card gap-0 overflow-hidden rounded-3xl border-border-button-default py-4"
            style={{
              backgroundImage:
                'linear-gradient(125deg, transparent 0%, color-mix(in srgb, var(--health-recovery, #2E947F) 11%, transparent) 100%)',
            }}
          >
            <CardContent className="flex items-center justify-between gap-3 px-4">
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">
                    Labs &amp; checkups
                  </span>
                  <Badge variant="secondary" className="text-[10px] font-bold" style={{ color: 'var(--h-nutrition, #E07A2E)' }}>
                    2 due
                  </Badge>
                </div>
                <p className="text-caption-1-regular leading-snug text-text-secondary">
                  5/7 panels completed · CBC &amp; Thyroid due next. Last draw Nov 2026.
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    haptics.tap()
                    setView('labs')
                  }}
                  className="mt-0.5 h-auto px-0 text-[11px] font-bold uppercase tracking-[0.1em]"
                  style={{ color: 'var(--health-strain, #2168C1)' }}
                >
                  Open Labs &amp; Records
                  <RiArrowRightLine data-icon="inline-end" aria-hidden="true" />
                </Button>
              </div>
              <RiFlaskLine aria-hidden="true" className="size-8 shrink-0 text-text-secondary" />
            </CardContent>
          </Card>

          {/* Doctor Health Report button with document download icon */}
          <Button
            variant="secondary"
            onClick={() => {
              haptics.tap()
              openSheet('copy')
            }}
            className="health-reference-card h-13 w-full justify-start gap-3 rounded-2xl border border-border-button-default px-4 text-xs font-bold uppercase tracking-[0.12em] text-text-primary"
          >
            <RiFileDownloadLine aria-hidden="true" className="size-5" style={{ color: 'var(--health-strain, #2168C1)' }} />
            Doctor health report (PDF summary)
          </Button>
        </>
      ) : view === 'body' ? (
        <BodyCompView data={data} onOpenLabs={() => setView('labs')} />
      ) : (
        <LabsRecordsView
          data={data}
          addOpen={addOpen}
          onAddClose={() => setAddOpen(false)}
        />
      )}
    </div>
  )
}
