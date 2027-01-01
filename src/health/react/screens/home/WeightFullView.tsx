/**
 * Full-page Weight & Body Composition view modeled on the user's reference screenshots.
 * Built with shadcn/ui (Card, Badge, Progress, Separator), beUI (Button), LineChart, and SwipeRow.
 * Uses real weight readings, height/waist/age profile data, and connected bodyFat when available.
 */
import { useMemo, useState, useSyncExternalStore } from 'react'
import { RiAddLine, RiArrowRightSLine, RiScales2Line } from '@remixicon/react'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import SwipeRow from '@/components/SwipeRow'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { dayKey } from '../../../core/util'
import { latestScan, onScans, scanVersion } from '../../../data/bodyScan'
import type { AppData } from '../../../data/health'
import { connectedHeightCm, myAge, myHeight } from '../../../data/profile'
import { logWeight, removeWeight, validKg, weightEntries, weightGoal, weightPoints } from '../../../data/weight'
import { useVersion } from '../../kit/useVersion'
import { kgText, r1, short, signed } from './WeightPanel'

const RANGES = [
  { id: '7', label: '7D', days: 7 },
  { id: '30', label: '30D', days: 30 },
  { id: '90', label: '90D', days: 90 },
  { id: '365', label: '1Y', days: 365 },
] as const
type RangeId = (typeof RANGES)[number]['id']

const dateOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const longDate = (key: string) => dateOf(key).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })

type CompSex = 'male' | 'female'
type BmiGuideline = 'asian' | 'global'
const BODYCOMP_PREFS_KEY = 'h2ai.bodycomp.prefs.v1'

function readBodyCompPrefs(): { sex: CompSex | null; guideline: BmiGuideline } {
  try {
    const raw = localStorage.getItem(BODYCOMP_PREFS_KEY)
    if (!raw) return { sex: null, guideline: 'asian' }
    const p = JSON.parse(raw) as Partial<{ sex: CompSex | null; guideline: BmiGuideline }>
    return {
      sex: p.sex === 'male' || p.sex === 'female' ? p.sex : null,
      guideline: p.guideline === 'global' ? 'global' : 'asian',
    }
  } catch {
    return { sex: null, guideline: 'asian' }
  }
}

function bmiCategory(bmi: number, guideline: BmiGuideline) {
  const hi = guideline === 'asian' ? 22.9 : 24.9
  const risk = guideline === 'asian' ? 25.0 : 30.0
  if (bmi < 18.5) return { label: 'Underweight', color: 'var(--health-strain)' }
  if (bmi <= hi) return { label: 'Healthy Range', color: '#10B981' }
  if (bmi < risk) return { label: 'Overweight', color: '#F59E0B' }
  return { label: 'Obese', color: 'var(--danger)' }
}

/** Map BMI 15..35 onto 0..100% across the 4 visual bands. */
function bmiPosition(bmi: number) {
  const clamped = Math.max(15, Math.min(35, bmi))
  return ((clamped - 15) / 20) * 100
}

function arrowDelta(n: number) {
  const rounded = r1(n)
  if (rounded === 0) return '0.0 kg'
  return `${rounded > 0 ? '↑' : '↓'} ${Math.abs(rounded).toFixed(1)} kg`
}

export function WeightFullView({
  data,
  onClose: _onClose,
}: {
  data: AppData | null
  onClose: () => void
}) {
  useVersion()
  useSyncExternalStore(onScans, scanVersion)
  const [range, setRange] = useState<RangeId>('7')
  const [logging, setLogging] = useState(false)
  const [editDay, setEditDay] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')

  const today = data ? dayKey(data.now) : dayKey(new Date())
  const allPoints = useMemo(() => weightPoints(data?.insights?.trends.weight), [data])
  const logged = useMemo(() => weightEntries(), [])
  const latest = allPoints[allPoints.length - 1]
  const goal = weightGoal()

  // Single source of truth: align with Vitals BodyCompView (`bodyScan.ts` + `h2ai.bodycomp.prefs.v1`)
  const scan = latestScan()
  const sv = scan?.values
  const prefs = readBodyCompPrefs()
  const scanSex: CompSex = scan?.about?.gender?.toLowerCase().includes('f') ? 'female' : 'male'
  const sex = prefs.sex ?? scanSex
  const guideline = prefs.guideline
  const bmiHi = guideline === 'asian' ? 22.9 : 24.9
  const bmiRisk = guideline === 'asian' ? 25.0 : 30.0

  const heightCm = myHeight() ?? connectedHeightCm(data?.byId.get('height')?.latest?.value)
  const heightM = heightCm ? heightCm / 100 : null
  const healthyMin = heightM ? r1(18.5 * heightM * heightM) : null
  const healthyMax = heightM ? r1(bmiHi * heightM * heightM) : null
  const idealKg = goal ?? (heightM ? r1(21.8 * heightM * heightM) : null)

  const activeRange = RANGES.find((r) => r.id === range)!
  const rangeDays = activeRange.days
  const cutoff = useMemo(() => {
    const base = data?.now ?? new Date()
    const d = new Date(base)
    d.setDate(d.getDate() - (rangeDays - 1))
    return dayKey(d)
  }, [data?.now, rangeDays])

  const shownPoints = useMemo(() => {
    const filtered = allPoints.filter((p) => p.day >= cutoff)
    return filtered.length ? filtered : allPoints.slice(-rangeDays)
  }, [allPoints, cutoff, rangeDays])

  const chartDomain: [number, number] | undefined = useMemo(() => {
    if (shownPoints.length < 2) return undefined
    const vals = shownPoints.map((p) => p.kg)
    if (idealKg !== null) vals.push(idealKg)
    const min = Math.floor((Math.min(...vals) - 1.5) * 2) / 2
    const max = Math.ceil((Math.max(...vals) + 1.5) * 2) / 2
    return [Math.max(20, min), max]
  }, [shownPoints, idealKg])

  const firstShown = shownPoints[0]
  const delta = latest && firstShown && shownPoints.length > 1 ? latest.kg - firstShown.kg : null
  const toGo = latest && idealKg !== null ? latest.kg - idealKg : null

  const last7 = allPoints.slice(-7)
  const avg7 = last7.length ? last7.reduce((s, p) => s + p.kg, 0) / last7.length : null
  const delta7 = last7.length > 1 ? last7[last7.length - 1].kg - last7[0].kg : null

  const bmi = sv?.bmi ?? (latest && heightM ? latest.kg / (heightM * heightM) : null)
  const bmiMeta = bmi !== null ? bmiCategory(bmi, guideline) : null

  const age = scan?.about?.age ?? myAge() ?? 28
  const rawBodyFat = sv?.bodyFat ?? data?.byId.get('bodyFat')?.latest?.value
  const hasRealFat = typeof rawBodyFat === 'number' && Number.isFinite(rawBodyFat)
  const sexOffset = sex === 'male' ? 16.2 : 5.4
  const bodyFatPct = hasRealFat
    ? Math.max(4, Math.min(55, rawBodyFat))
    : bmi !== null
      ? Math.max(8, Math.min(45, 1.2 * bmi + 0.23 * age - sexOffset))
      : null
  const kgRef = sv?.weight ?? latest?.kg ?? null
  const fatKg = sv?.fatMass ?? (kgRef !== null && bodyFatPct !== null ? (kgRef * bodyFatPct) / 100 : null)
  const leanKg = sv?.fatFreeWeight ?? (kgRef !== null && fatKg !== null ? Math.max(0, kgRef - fatKg) : null)
  const leanPct = kgRef !== null && leanKg !== null && kgRef > 0 ? (leanKg / kgRef) * 100 : bodyFatPct !== null ? Math.max(0, 100 - bodyFatPct) : null
  const waterPct = sv?.bodyWater ?? (kgRef !== null && leanKg !== null && kgRef > 0 ? ((leanKg * 0.722) / kgRef) * 100 : null)
  const waterL = sv?.waterWeight ?? (kgRef !== null && waterPct !== null ? (kgRef * waterPct) / 100 : null)
  const bmr = sv?.bmr ?? (kgRef !== null && heightCm ? Math.round(10 * kgRef + 6.25 * heightCm - 5 * age + 5) : null)

  const submitWeight = (e: React.FormEvent) => {
    e.preventDefault()
    const val = Number(draft.replace(',', '.'))
    if (!validKg(val)) {
      setError('Enter a weight between 20 and 300 kg.')
      return
    }
    const targetDay = editDay ?? today
    logWeight(targetDay, val)
    haptics.success()
    requestRefresh()
    toast(`Saved ${kgText(val)} kg`)
    setLogging(false)
    setEditDay(null)
    setDraft('')
    setError('')
  }

  const openLog = (day?: string, currentKg?: number) => {
    setEditDay(day ?? null)
    setDraft(currentKg !== undefined ? kgText(currentKg) : latest ? kgText(latest.kg) : '')
    setError('')
    setLogging(true)
  }

  const recentWeighIns = [...allPoints].reverse().slice(0, 8)
  const fatZone: [number, number] =
    sex === 'male' ? (guideline === 'asian' ? [12, 21] : [14, 24]) : guideline === 'asian' ? [19, 28] : [21, 31]
  const leanZone: [number, number] = [100 - fatZone[1], 100 - fatZone[0]]
  const fatStatusColor = bodyFatPct !== null && bodyFatPct > fatZone[1] ? '#F59E0B' : '#10B981'
  const leanStatusColor = leanPct !== null && leanPct < leanZone[0] ? '#F59E0B' : '#10B981'
  const waterZone: [number, number] = sex === 'male' ? [50, 65] : [45, 60]
  const waterStatusColor = waterPct !== null && waterPct < waterZone[0] ? '#F59E0B' : '#38BDF8'
  const bodyComp = latest && leanPct !== null && bodyFatPct !== null && leanKg !== null && fatKg !== null && waterPct !== null && waterL !== null
    ? [
        { label: 'Lean mass', meta: `${leanPct.toFixed(1)}%`, value: `${leanKg.toFixed(1)} kg`, pct: leanPct, zone: leanZone, color: leanStatusColor },
        { label: 'Body fat', meta: `${bodyFatPct.toFixed(1)}%`, value: `${fatKg.toFixed(1)} kg`, pct: bodyFatPct, zone: fatZone, color: fatStatusColor },
        { label: 'Body water', meta: `${waterPct.toFixed(1)}%`, value: `${waterL.toFixed(1)} L`, pct: waterPct, zone: waterZone, color: waterStatusColor },
        ...(bmr !== null
          ? [{ label: 'Basal metabolic rate', meta: 'Optimal', value: `${bmr.toLocaleString()} kcal`, pct: Math.min(100, Math.round((bmr / 2400) * 100)), zone: [62, 82] as [number, number], color: '#10B981' }]
          : []),
      ]
    : []

  return (
    <div className="health-overview ai-scope flex flex-col gap-3 pb-6" dir="ltr">
      {/* Compact single context bar (avoids duplicating sheet header controls & title) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-background-secondary-default text-text-secondary">
            <RiScales2Line aria-hidden="true" className="size-4" />
          </span>
          <p className="truncate text-caption-1-regular text-text-secondary">
            {healthyMin !== null && healthyMax !== null
              ? `Healthy range · ${healthyMin.toFixed(1)} – ${healthyMax.toFixed(1)} kg`
              : 'Add height in profile for BMI range'}
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => openLog()}
          className="shrink-0 rounded-full px-3.5"
        >
          <RiAddLine data-icon="inline-start" aria-hidden="true" />
          Log
        </Button>
      </div>

      {/* Inline log / edit form */}
      {logging && (
        <Card className="health-reference-card gap-3 rounded-3xl border-border-button-default py-4">
          <CardContent className="px-4">
            <form onSubmit={submitWeight} className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-body-2-semibold text-text-primary">
                  {editDay ? `Edit weight · ${longDate(editDay)}` : 'Log today’s weight'}
                </span>
                <Button variant="ghost" size="sm" onClick={() => setLogging(false)}>Cancel</Button>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  autoFocus
                  value={draft}
                  onChange={(e) => { setDraft(e.target.value); setError('') }}
                  placeholder="72.0"
                  aria-label="Weight in kilograms"
                  className="tabular-nums h-11 flex-1 rounded-xl text-body-semibold"
                />
                <span className="text-body-2-medium text-text-secondary">kg</span>
                <Button type="submit" variant="primary" className="h-11 rounded-xl px-4">Save</Button>
              </div>
              {error && <p role="alert" className="text-caption-1-regular text-text-error-primary">{error}</p>}
            </form>
          </CardContent>
        </Card>
      )}

      {/* Hero weight + segmented range + trend chart */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardHeader className="gap-1 px-4 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="tabular-nums text-display-2-bold leading-none text-text-primary">
                  {latest ? kgText(latest.kg) : '–'}
                </span>
                <span className="text-body-2-medium text-text-secondary">kg</span>
                {delta !== null && (
                  <Badge variant="secondary" className="tabular-nums font-semibold">
                    {signed(delta)} ({activeRange.label})
                  </Badge>
                )}
              </div>
              <CardDescription className="mt-1.5 text-caption-1-regular text-text-secondary">
                {latest ? `${longDate(latest.day)} · Latest weigh-in` : 'No weigh-ins yet'}
              </CardDescription>
            </div>

            {idealKg !== null && (
              <div className="flex shrink-0 flex-col items-end text-end leading-tight">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                  {goal !== null ? 'Target' : 'Ideal target'}
                </span>
                <span className="tabular-nums mt-0.5 text-title-3-semibold text-text-primary">
                  {kgText(idealKg)} <span className="text-caption-1-regular text-text-secondary">kg</span>
                </span>
                {toGo !== null && (
                  <span className="tabular-nums mt-0.5 text-caption-2-medium" style={{ color: 'var(--health-recovery)' }}>
                    {Math.abs(r1(toGo)) < 0.2 ? 'At target' : `${Math.abs(r1(toGo)).toFixed(1)} kg to go`}
                  </span>
                )}
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-4">
          {/* Range switcher */}
          <div role="group" aria-label="Weight trend range" className="grid grid-cols-4 gap-1 rounded-xl bg-background-secondary-default p-1">
            {RANGES.map((r) => (
              <Button
                key={r.id}
                variant={range === r.id ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={range === r.id}
                onClick={() => setRange(r.id)}
                className="h-8 rounded-lg text-xs font-bold"
              >
                {r.label}
              </Button>
            ))}
          </div>

          {shownPoints.length >= 2 ? (
            <div data-no-pager className="touch-pan-y">
              <LineChart
                categories={shownPoints.map((p) => short(p.day))}
                series={[
                  {
                    id: 'weight',
                    name: 'Weight (kg)',
                    color: '#10B981',
                    values: shownPoints.map((p) => p.kg),
                    formatValue: (v) => kgText(v),
                  },
                ]}
                domain={chartDomain}
                variant="area"
                curve="linear"
                formatValue={(v) => `${kgText(v)} kg`}
                formatTick={(v) => v.toFixed(1)}
                label="Weight trend chart in kilograms"
              >
                <LineChartPlot
                  height={188}
                  showGrid
                  showValueAxis
                  showPointValues
                  fadeEdges={false}
                  referenceLine={
                    idealKg !== null
                      ? {
                          value: idealKg,
                          label: `${goal !== null ? 'Goal' : 'Ideal'} ${kgText(idealKg)}`,
                          color: '#818CF8',
                        }
                      : undefined
                  }
                />
                <LineChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg">
                  {({ category, index }) => {
                    const pt = shownPoints[index]
                    return (
                      <div className="flex min-w-32 flex-col gap-1 whitespace-nowrap">
                        <span className="text-[11px] font-semibold text-ink-2">{category}</span>
                        <div className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: '#10B981' }}
                            />
                            Weight
                          </span>
                          <span className="tabular-nums text-xs font-bold text-ink">
                            {pt ? `${kgText(pt.kg)} kg` : '–'}
                          </span>
                        </div>
                        {idealKg !== null && (
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                              <span
                                aria-hidden="true"
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: '#818CF8' }}
                              />
                              Goal
                            </span>
                            <span className="tabular-nums text-xs font-bold text-ink">
                              {kgText(idealKg)} kg
                            </span>
                          </div>
                        )}
                      </div>
                    )
                  }}
                </LineChartTooltip>
              </LineChart>
              {idealKg !== null && (
                <div className="mt-2 flex items-center justify-between gap-2 px-1 text-caption-2-medium text-text-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: '#10B981' }} />
                    Weight
                  </span>
                  <span className="tabular-nums inline-flex items-center gap-1.5 font-semibold text-text-primary">
                    <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: '#818CF8' }} />
                    {goal !== null ? 'Goal' : 'Ideal'}: {kgText(idealKg)} kg
                    {toGo !== null && Math.abs(r1(toGo)) >= 0.2 ? ` (${Math.abs(r1(toGo)).toFixed(1)} kg to go)` : ''}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <p className="rounded-xl bg-background-secondary-default px-3 py-5 text-center text-caption-1-regular text-text-secondary">
              Log another weigh-in to see your trend line.
            </p>
          )}
        </CardContent>
      </Card>

      {/* BODY MASS INDEX (BMI) */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardHeader className="gap-1 px-4 pb-3">
          <CardTitle className="text-xs font-bold uppercase tracking-widest text-text-primary">
            Body mass index (BMI)
          </CardTitle>
          {bmi !== null && (
            <CardAction className="flex flex-col items-end leading-tight">
              <span className="text-caption-2-regular text-text-secondary">Ideal BMI</span>
              <span className="tabular-nums text-body-semibold font-bold" style={{ color: '#818CF8' }}>21.8</span>
            </CardAction>
          )}
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-4">
          {bmi !== null && bmiMeta ? (
            <>
              <div className="flex items-baseline gap-2.5">
                <span className="tabular-nums text-title-1-bold leading-none text-text-primary">
                  {bmi.toFixed(1)}
                </span>
                <Badge variant="secondary" style={{ color: bmiMeta.color }}>
                  {bmiMeta.label}
                </Badge>
              </div>

              <div className="relative pt-4">
                <span
                  aria-hidden="true"
                  className="absolute top-0 -translate-x-1/2 text-[9px] font-bold uppercase tracking-wider"
                  style={{ left: `${bmiPosition(21.8)}%`, color: '#818CF8' }}
                >
                  Ideal
                </span>
                <div className="grid grid-cols-4 gap-1">
                  <div className="h-2.5 rounded-full" style={{ backgroundColor: 'var(--health-strain)' }} />
                  <div className="h-2.5 rounded-full" style={{ backgroundColor: 'var(--health-recovery)' }} />
                  <div className="h-2.5 rounded-full" style={{ backgroundColor: 'var(--h-nutrition)' }} />
                  <div className="h-2.5 rounded-full" style={{ backgroundColor: 'var(--danger)' }} />
                </div>
                <span
                  aria-hidden="true"
                  className="absolute top-3.5 h-3.5 w-0.5 -translate-x-1/2 rounded-full"
                  style={{ left: `${bmiPosition(21.8)}%`, backgroundColor: '#818CF8' }}
                />
                <span
                  aria-hidden="true"
                  className="absolute top-3 size-4 -translate-x-1/2 rounded-full border-2 border-surface shadow"
                  style={{ left: `${bmiPosition(bmi)}%`, backgroundColor: bmiMeta.color }}
                />
                <div className="tabular-nums mt-2 grid grid-cols-4 gap-1 text-center text-[10px] font-medium text-text-secondary">
                  <span>&lt;18.5</span>
                  <span style={{ color: '#10B981' }}>18.5 – {bmiHi.toFixed(1)}</span>
                  <span>{(bmiHi + 0.1).toFixed(1)} – {(bmiRisk - 0.1).toFixed(1)}</span>
                  <span>{bmiRisk.toFixed(0)}+</span>
                </div>
              </div>
            </>
          ) : (
            <p className="rounded-xl bg-background-secondary-default px-3 py-3 text-caption-1-regular text-text-secondary">
              Add your height in Profile to calculate your BMI and healthy range.
            </p>
          )}
        </CardContent>
      </Card>

      {/* BODY COMP */}
      {bodyComp.length > 0 && (
        <section aria-label="Body composition" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-widest text-text-secondary">
              Body composition
            </span>
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-text-secondary">
              <span aria-hidden="true" className="inline-block h-3 w-2.5 border-x border-dashed border-ink/60 bg-ink/10" />
              Healthy target zone
            </span>
          </div>
          {bodyComp.map((item) => (
            <Card key={item.label} className="health-reference-card gap-2 rounded-2xl border-border-button-default py-3.5">
              <CardContent className="flex flex-col gap-2.5 px-4">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-primary">{item.label}</span>
                    <span className="tabular-nums text-xs font-semibold" style={{ color: item.color }}>{item.meta}</span>
                  </div>
                  <span className="tabular-nums text-body-semibold font-bold text-text-primary">{item.value}</span>
                </div>
                <div className="relative">
                  <Progress
                    value={Math.min(100, Math.max(0, Math.round(item.pct)))}
                    aria-label={`${item.label}: ${item.meta}`}
                    className="hatched-progress h-3.5 rounded-md [&>[data-slot=progress-indicator]]:rounded-md [&>[data-slot=progress-indicator]]:bg-current"
                    style={{ color: item.color }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-y-0.5 border-x-2 border-dashed border-ink/65 bg-ink/10"
                    style={{ left: `${item.zone[0]}%`, width: `${item.zone[1] - item.zone[0]}%` }}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      )}

      {/* RECENT WEIGH-INS */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardHeader className="gap-1 px-4 pb-2">
          <CardTitle className="text-xs font-bold uppercase tracking-widest text-text-primary">
            Recent weigh-ins
          </CardTitle>
          {avg7 !== null && (
            <CardAction>
              <Badge
                variant="secondary"
                className="tabular-nums gap-1.5"
              >
                7-day avg {kgText(avg7)} kg
                {delta7 !== null && (
                  <span style={{ color: delta7 <= 0 ? '#10B981' : '#F59E0B' }}>
                    {arrowDelta(delta7)}
                  </span>
                )}
              </Badge>
            </CardAction>
          )}
        </CardHeader>

        <CardContent className="flex flex-col px-0">
          {recentWeighIns.length > 0 ? (
            recentWeighIns.map((pt, i) => {
              const prev = recentWeighIns[i + 1]
              const diff = prev ? pt.kg - prev.kg : null
              const canDelete = logged.some((e) => e.day === pt.day)
              const row = (
                <div className="flex w-full min-w-0 items-center justify-between gap-3 px-4 py-2.5">
                  <div className="flex min-w-0 flex-col leading-tight">
                    <span className="text-body-2-semibold text-text-primary">
                      {pt.day === today ? 'Today' : longDate(pt.day)}
                    </span>
                    <span className="text-caption-2-regular text-text-secondary">
                      {canDelete ? 'Logged weigh-in' : 'Synced reading'}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <div className="flex flex-col items-end leading-tight">
                      <span className="tabular-nums text-body-semibold font-bold text-text-primary">
                        {kgText(pt.kg)} kg
                      </span>
                      {diff !== null && (
                        <span className="tabular-nums text-caption-2-medium text-text-secondary">
                          {arrowDelta(diff)}
                        </span>
                      )}
                    </div>
                    {canDelete && (
                      <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 text-text-secondary opacity-60 rtl:rotate-180" />
                    )}
                  </div>
                </div>
              )

              return (
                <div key={pt.day}>
                  {i > 0 && <Separator className="mx-4 w-auto" />}
                  {canDelete ? (
                    <SwipeRow
                      label={`${kgText(pt.kg)} kg on ${longDate(pt.day)}`}
                      height={56}
                      radius={12}
                      rowColor="transparent"
                      textColor="var(--ink)"
                      drawerColor="transparent"
                      actionColor="var(--critical)"
                      commitAt={0.5}
                      resistance={0.8}
                      actionWidth={84}
                      onPress={() => openLog(pt.day, pt.kg)}
                      onCommit={() => {
                        removeWeight(pt.day)
                        haptics.success()
                        requestRefresh()
                        toast(`Deleted ${kgText(pt.kg)} kg from ${short(pt.day)}`, {
                          label: 'Undo',
                          run: () => {
                            logWeight(pt.day, pt.kg)
                            requestRefresh()
                          },
                        })
                      }}
                    >
                      {row}
                    </SwipeRow>
                  ) : (
                    row
                  )}
                </div>
              )
            })
          ) : (
            <p className="mx-4 rounded-xl bg-background-secondary-default px-3 py-3 text-caption-1-regular text-text-secondary">
              No weigh-ins recorded yet. Tap + Log to add your first reading.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
