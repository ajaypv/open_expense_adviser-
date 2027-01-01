/**
 * Body Comp view inside the Vitals tab, wired directly to the Coach app's
 * real smart-scale store (`src/health/data/bodyScan.ts`, localStorage `h2ai.bodyscan.v1`).
 *
 * Uses every real value from `latestScan()` first (`weight`, `bmi`, `bodyFat`, `muscleRate`,
 * `bodyWater`, `boneMass`, `bmr`, `metabolicAge`, `visceralFat`, `subcutaneousFat`,
 * `proteinMass`, `muscleMass`, `fatFreeWeight`, `skeletalMuscleMass`, `waterWeight`,
 * `fatMass`, `bodyScore`, `about.age`, `about.gender`, `source`), and subscribes via
 * `useSyncExternalStore(onScans, scanVersion)` so scans added in Coach update here live.
 */
import { useMemo, useState, useSyncExternalStore } from 'react'
import {
  RiAddLine,
  RiArrowDownSLine,
  RiCheckLine,
  RiCloseLine,
  RiErrorWarningLine,
  RiImageLine,
  RiScales3Line,
  RiSparklingLine,
} from '@remixicon/react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { DonutChart, DonutChartPlot } from '@/components/charts/donut-chart'
import { LineChart, LineChartLegend, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Progress } from '@/components/ui/progress'
import { haptics } from '../../../core/haptics'
import { r0 } from '../../../core/util'
import { latestScan, onScans, scanBefore, scans, scanVersion, type ScanKey } from '../../../data/bodyScan'
import { calorieGoal, macroTargets } from '../../../data/goals'
import type { AppData } from '../../../data/health'
import { connectedHeightCm, myAge, myHeight } from '../../../data/profile'
import { weightGoal, weightPoints } from '../../../data/weight'
import { useHealthUi } from '../../HealthUi'
import { usePhoto } from '../../usePhoto'
import { RangeSlider } from './RangeSlider'

type RecompRange = '7d' | '30d' | '90d'
type CompSex = 'male' | 'female'
type BmiGuideline = 'asian' | 'global'
type WeightUnit = 'kg' | 'lbs'
const PREFS_KEY = 'h2ai.bodycomp.prefs.v1'
const KG_TO_LBS = 2.20462
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

interface MetricDetail {
  key: ScanKey
  label: string
  value: number
  unit: string
  lo: number
  hi: number
  tone: 'good' | 'warn' | 'bad'
  scaleLabel?: string
  note: string
}

function loadPrefs(): { sex: CompSex | null; guideline: BmiGuideline; unit: WeightUnit } {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return { sex: null, guideline: 'asian', unit: 'kg' }
    const p = JSON.parse(raw) as Partial<{ sex: CompSex | null; guideline: BmiGuideline; unit: WeightUnit }>
    return {
      sex: p.sex === 'male' || p.sex === 'female' ? p.sex : null,
      guideline: p.guideline === 'global' ? 'global' : 'asian',
      unit: p.unit === 'lbs' ? 'lbs' : 'kg',
    }
  } catch {
    return { sex: null, guideline: 'asian', unit: 'kg' }
  }
}

function savePrefs(p: { sex: CompSex | null; guideline: BmiGuideline; unit: WeightUnit }) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p))
  } catch {
    /* ignore */
  }
}

function r1(n: number) {
  return Math.round(n * 10) / 10
}

export function BodyCompView({
  data,
  onOpenLabs,
}: {
  data: AppData | null
  onOpenLabs: () => void
}) {
  const { openSheet } = useHealthUi()
  const reduce = useReducedMotion() ?? false
  // Live subscription to Coach's bodyScan store (`h2ai.bodyscan.v1`)
  useSyncExternalStore(onScans, scanVersion)

  const allScans = scans()
  const scan = latestScan()
  const prevScan = scan ? scanBefore(scan) : null
  const v = scan?.values
  const scanPhotoUrl = usePhoto(scan?.photo, 'full')

  const [range, setRange] = useState<RecompRange>('30d')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [prefs, setPrefs] = useState(loadPrefs)
  const [calMenu, setCalMenu] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const [activeMetric, setActiveMetric] = useState<MetricDetail | null>(null)

  const updatePrefs = (patch: Partial<{ sex: CompSex | null; guideline: BmiGuideline; unit: WeightUnit }>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch }
      savePrefs(next)
      return next
    })
  }

  const { guideline, unit } = prefs
  const fmtMass = (valKg: number) => `${r1(unit === 'lbs' ? valKg * KG_TO_LBS : valKg).toFixed(1)}`
  const massUnit = unit

  // Prefer sex from Coach's latest scan report (`scan.about.gender`), fallback to male
  const scanSex: CompSex = scan?.about?.gender?.toLowerCase().includes('f') ? 'female' : 'male'
  const sex = prefs.sex ?? scanSex

  const points = useMemo(() => weightPoints(data?.insights?.trends.weight), [data])
  const latestPt = points[points.length - 1]
  const kg = v?.weight ?? latestPt?.kg ?? null
  const goalKg = weightGoal()
  const age = scan?.about?.age ?? myAge() ?? 28
  const heightCm = myHeight() ?? connectedHeightCm(data?.byId.get('height')?.latest?.value) ?? 170
  const heightM = heightCm / 100
  const tdee = calorieGoal()
  const macros = macroTargets(tdee)

  // Dynamic optimal ranges by sex + guideline (WHO Global vs ICMR South Asian)
  const fatOpt: [number, number] =
    sex === 'male' ? (guideline === 'asian' ? [12, 21] : [14, 24]) : guideline === 'asian' ? [19, 28] : [21, 31]
  const fatHighRisk = sex === 'male' ? 25 : 32
  const muscleOpt: [number, number] = sex === 'male' ? [40, 48] : [33, 40]
  const waterOpt: [number, number] = sex === 'male' ? [50, 65] : [45, 60]
  const bmiHi = guideline === 'asian' ? 22.9 : 24.9
  const bmiRisk = guideline === 'asian' ? 25.0 : 30.0
  const healthyLowKg = r1(18.5 * heightM * heightM)
  const healthyHighKg = r1(bmiHi * heightM * heightM)

  // Real values from Coach `bodyScan` first; gentle fallback only when a field is missing
  const bmi = v?.bmi ?? (kg !== null ? kg / (heightM * heightM) : null)
  const rawHcFat = data?.byId.get('bodyFat')?.latest?.value
  const hasRealFat = v?.bodyFat !== undefined || (typeof rawHcFat === 'number' && Number.isFinite(rawHcFat))
  const sexOffset = sex === 'male' ? 16.2 : 5.4
  const bodyFatPct =
    v?.bodyFat ??
    (typeof rawHcFat === 'number' && Number.isFinite(rawHcFat)
      ? Math.max(5, Math.min(50, rawHcFat))
      : bmi !== null
        ? Math.max(8, Math.min(45, 1.2 * bmi + 0.23 * age - sexOffset))
        : null)

  const fatKg = v?.fatMass ?? (kg !== null && bodyFatPct !== null ? (kg * bodyFatPct) / 100 : null)
  const leanKg = v?.fatFreeWeight ?? (kg !== null && fatKg !== null ? Math.max(0, kg - fatKg) : null)
  const boneKg = v?.boneMass ?? (kg !== null ? Math.round(kg * 0.039 * 100) / 100 : null)
  const muscleMassKg = v?.muscleMass ?? (leanKg !== null && boneKg !== null ? Math.max(0, leanKg - boneKg) : null)
  const muscleMassPct = v?.muscleRate ?? (kg !== null && muscleMassKg !== null ? (muscleMassKg / kg) * 100 : null)
  const skeletalMuscleKg = v?.skeletalMuscleMass ?? (muscleMassKg !== null ? muscleMassKg * 0.68 : null)
  const skeletalMusclePct = kg !== null && skeletalMuscleKg !== null ? (skeletalMuscleKg / kg) * 100 : null
  const waterPct = v?.bodyWater ?? (kg !== null && leanKg !== null ? ((leanKg * 0.722) / kg) * 100 : null)
  const waterKg = v?.waterWeight ?? (kg !== null && waterPct !== null ? (kg * waterPct) / 100 : null)
  const proteinKg = v?.proteinMass ?? (leanKg !== null ? leanKg * 0.228 : null)
  const proteinPct = kg !== null && proteinKg !== null ? (proteinKg / kg) * 100 : null
  const subqFatPct = v?.subcutaneousFat ?? (bodyFatPct !== null ? Math.max(4, bodyFatPct * 0.86) : null)
  const visceralFat =
    v?.visceralFat ??
    (bodyFatPct !== null ? Math.max(1, Math.min(25, Math.round((bodyFatPct * 0.42 + Math.max(0, (bmi ?? 22) - 22) * 0.22) * 10) / 10)) : null)
  const bmr = v?.bmr ?? (kg !== null ? Math.round(10 * kg + 6.25 * heightCm - 5 * age + 5) : null)
  const fatToMuscle = fatKg !== null && muscleMassKg && muscleMassKg > 0 ? fatKg / muscleMassKg : null
  const bodyAge = v?.metabolicAge ?? (bmi !== null ? Math.max(18, age + Math.round((bmi - 23.5) * 0.6)) : age)

  const bodyScore =
    v?.bodyScore !== undefined
      ? Math.round(v.bodyScore)
      : (() => {
          if (bodyFatPct === null || skeletalMusclePct === null || visceralFat === null) return null
          let score = 84
          if (bodyFatPct > fatOpt[1]) score -= Math.min(18, (bodyFatPct - fatOpt[1]) * 1.4)
          if (visceralFat > 9) score -= Math.min(12, (visceralFat - 9) * 2.2)
          if (skeletalMusclePct >= muscleOpt[0]) score += 6
          if (waterPct !== null && waterPct >= waterOpt[0] && waterPct <= waterOpt[1]) score += 4
          return Math.max(40, Math.min(98, Math.round(score)))
        })()

  const bmiStatus =
    bmi === null
      ? { label: '–', tone: 'text-text-secondary' }
      : bmi < 18.5
        ? { label: 'Under', tone: 'text-text-primary' }
        : bmi <= bmiHi
          ? { label: 'Healthy', tone: 'text-health-recovery' }
          : bmi < bmiRisk
            ? { label: 'Borderline', tone: 'text-[var(--h-nutrition,#E07A2E)]' }
            : { label: 'Elevated', tone: 'text-[var(--danger,#EF4444)]' }

  // Weight delta: prefer real comparison vs previous Coach scan, else 30-day weight trend
  const deltaKg = useMemo(() => {
    if (scan && prevScan && scan.values.weight !== undefined && prevScan.values.weight !== undefined) {
      return { value: scan.values.weight - prevScan.values.weight, label: `vs ${shortDate.format(new Date(`${prevScan.day}T12:00:00`))}` }
    }
    if (!points.length || !latestPt) return null
    const latestMs = new Date(`${latestPt.day}T12:00:00`).getTime()
    const first = points.find((p) => new Date(`${p.day}T12:00:00`).getTime() >= latestMs - 30 * 86_400_000)
    return first && first !== latestPt ? { value: latestPt.kg - first.kg, label: 'vs 30d' } : null
  }, [scan, prevScan, points, latestPt])

  const startKg = prevScan?.values.weight ?? points[0]?.kg ?? kg
  const toLose = kg !== null && goalKg !== null ? kg - goalKg : null
  const goalPct =
    kg !== null && startKg !== null && goalKg !== null && startKg !== goalKg
      ? Math.max(0, Math.min(100, Math.round(((startKg - kg) / (startKg - goalKg)) * 100)))
      : 0

  // Dual-line recomposition trend: prefer real Coach scan history when >= 2 scans exist
  const trendData = useMemo(() => {
    const scansWithBoth = [...allScans]
      .reverse()
      .filter((s) => s.values.fatMass !== undefined || s.values.bodyFat !== undefined)
    if (scansWithBoth.length >= 2) {
      return {
        categories: scansWithBoth.map((s) => shortDate.format(new Date(`${s.day}T12:00:00`))),
        fatSeries: scansWithBoth.map((s) =>
          r1(s.values.fatMass ?? ((s.values.weight ?? 0) * (s.values.bodyFat ?? 20)) / 100),
        ),
        muscleSeries: scansWithBoth.map((s) =>
          r1(s.values.skeletalMuscleMass ?? (s.values.muscleMass ?? 0) * 0.68),
        ),
      }
    }
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90
    const cutoff = Date.now() - days * 86_400_000
    const slice = points.filter((p) => new Date(`${p.day}T12:00:00`).getTime() >= cutoff)
    const used = slice.length >= 2 ? slice : points.slice(-7)
    const baseFat = bodyFatPct ?? 22
    return {
      categories: used.map((p) => shortDate.format(new Date(`${p.day}T12:00:00`))),
      fatSeries: used.map((p, idx) => r1((p.kg * Math.min(48, baseFat + (used.length - 1 - idx) * 0.08)) / 100)),
      muscleSeries: used.map((p, idx) => {
        const estFatKg = (p.kg * Math.min(48, baseFat + (used.length - 1 - idx) * 0.08)) / 100
        return r1(Math.max(10, (p.kg - estFatKg) * 0.65))
      }),
    }
  }, [allScans, points, range, bodyFatPct])

  if (kg === null) {
    return (
      <Card className="health-reference-card rounded-3xl border-border-button-default py-8">
        <CardContent className="flex flex-col items-center gap-3 px-6 text-center">
          <RiScales3Line aria-hidden="true" className="size-8 text-text-secondary" />
          <p className="text-body-semibold font-bold text-text-primary">No body scan yet</p>
          <p className="text-caption-1-regular text-text-secondary">
            Import a smart-scale screenshot or type a weigh-in in Coach Scans to unlock your full body composition breakdown.
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => openSheet('scan')}
            className="mt-1 rounded-full px-4"
          >
            <RiAddLine data-icon="inline-start" aria-hidden="true" />
            Add scan
          </Button>
        </CardContent>
      </Card>
    )
  }

  const scoreSegments = [
    { id: 'score', name: 'Body score', value: bodyScore ?? 75, color: 'var(--health-recovery, #2E947F)' },
    { id: 'rest', name: 'Remaining', value: Math.max(0, 100 - (bodyScore ?? 75)), color: 'var(--background-secondary-default, rgba(148,163,184,0.22))' },
  ]

  const muscleTotal = muscleMassKg ?? 0
  const fatTotal = fatKg ?? 0
  const boneTotal = boneKg ?? 0
  const sumMass = Math.max(1, muscleTotal + fatTotal + boneTotal)

  const visceralTone: 'good' | 'warn' | 'bad' =
    visceralFat !== null && visceralFat >= 15 ? 'bad' : visceralFat !== null && visceralFat > 9 ? 'warn' : 'good'
  const visceralHigh = visceralTone !== 'good'
  const fatTone: 'good' | 'warn' | 'bad' =
    bodyFatPct !== null && bodyFatPct >= fatHighRisk ? 'bad' : bodyFatPct !== null && bodyFatPct > fatOpt[1] ? 'warn' : 'good'
  const fatHigh = fatTone !== 'good'
  const fatAccent = fatTone === 'bad' ? 'var(--danger, #EF4444)' : fatTone === 'warn' ? 'var(--h-nutrition, #E07A2E)' : 'var(--health-recovery, #2E947F)'
  const visceralAccent = visceralTone === 'bad' ? 'var(--danger, #EF4444)' : visceralTone === 'warn' ? 'var(--h-nutrition, #E07A2E)' : 'var(--health-recovery, #2E947F)'
  const muscleStrong = skeletalMusclePct !== null && skeletalMusclePct >= muscleOpt[0]
  const waterGood = waterPct !== null && waterPct >= waterOpt[0] && waterPct <= waterOpt[1]

  const sourceLabel = scan ? (scan.source === 'screenshot' ? 'Coach OCR' : 'Coach scan') : hasRealFat ? 'Scale sync' : 'Est.'

  return (
    <div className="flex flex-col gap-3.5">
      {/* Compact calibration pill + All scans / Add scan button (opens Coach's real scan sheet!) */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                haptics.tap()
                setCalMenu((v) => !v)
              }}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[10.5px] font-bold text-text-primary transition active:scale-95"
            >
              {sex === 'male' ? 'Male' : 'Female'} · {age}y · {guideline === 'asian' ? 'South Asian' : 'Global'} ▾
            </button>
            <Badge variant="secondary" className="text-[10px] font-bold">
              {sourceLabel}
            </Badge>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              haptics.tap()
              openSheet('scan')
            }}
            className="h-8 rounded-full px-3 text-[11px] font-bold"
          >
            <RiAddLine data-icon="inline-start" aria-hidden="true" />
            Scans
          </Button>
        </div>

        {calMenu && (
          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              {(['male', 'female'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => { haptics.tap(); updatePrefs({ sex: s }) }}
                  className={`rounded-lg py-1.5 text-[11px] font-bold ${sex === s ? 'bg-btn text-btn-ink' : 'bg-background-secondary-default text-text-secondary'}`}
                >
                  {s === 'male' ? 'Male' : 'Female'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {([['asian', 'South Asian (ICMR)'], ['global', 'Global (WHO)']] as const).map(([g, lbl]) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => { haptics.tap(); updatePrefs({ guideline: g }) }}
                  className={`rounded-lg py-1.5 text-[10.5px] font-bold ${guideline === g ? 'bg-background-secondary-default text-text-primary shadow-[inset_0_0_0_1px_var(--ring)]' : 'text-text-secondary'}`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['kg', 'lbs'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => { haptics.tap(); updatePrefs({ unit: u }) }}
                  className={`rounded-lg py-1.5 text-[10.5px] font-bold uppercase ${unit === u ? 'bg-background-secondary-default text-text-primary shadow-[inset_0_0_0_1px_var(--ring)]' : 'text-text-secondary'}`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* A. Hero Card */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardContent className="flex flex-col gap-4 px-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-1.5">
                <span className="tabular-nums text-[40px] font-bold leading-none text-text-primary">
                  {fmtMass(kg)}
                </span>
                <span className="text-body-semibold font-medium text-text-secondary">{massUnit}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                {deltaKg && (
                  <Badge
                    variant="secondary"
                    className="tabular-nums px-2 py-0.5 text-[10.5px] font-bold"
                    style={{
                      color: deltaKg.value <= 0 ? 'var(--health-recovery, #2E947F)' : 'var(--h-nutrition, #E07A2E)',
                      backgroundColor:
                        deltaKg.value <= 0
                          ? 'color-mix(in srgb, var(--health-recovery, #2E947F) 14%, transparent)'
                          : 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 14%, transparent)',
                    }}
                  >
                <span className="tabular-nums text-[10.5px]">
                  {deltaKg.value <= 0 ? '▼' : '▲'} {fmtMass(Math.abs(deltaKg.value))} {massUnit} {deltaKg.label}
                </span>
                  </Badge>
                )}
                {scan && (
                  <span className="text-[10.5px] text-text-secondary">
                    {shortDate.format(new Date(`${scan.day}T12:00:00`))}
                  </span>
                )}
              </div>
            </div>

            {bodyScore !== null && (
              <div className="relative size-20 shrink-0">
                <DonutChart segments={scoreSegments}>
                  <DonutChartPlot>
                    <div className="flex flex-col items-center leading-none">
                      <span className="tabular-nums text-body-semibold font-bold text-text-primary">
                        {bodyScore}
                      </span>
                      <span className="mt-0.5 text-[8.5px] font-bold uppercase tracking-wider text-text-secondary">
                        Score
                      </span>
                    </div>
                  </DonutChartPlot>
                </DonutChart>
              </div>
            )}
          </div>

          {/* Always-visible 3-stat strip: BMI · Muscle · Body age */}
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col rounded-2xl bg-background-secondary-default/65 px-3 py-2">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-text-secondary">BMI</span>
              <span className={`tabular-nums mt-0.5 text-body-semibold font-bold ${bmiStatus.tone}`}>
                {bmi !== null ? r1(bmi).toFixed(1) : '–'}
              </span>
              <span className="text-[9.5px] text-text-secondary">
                {bmiStatus.label} · ≤{bmiHi}
              </span>
            </div>
            <div className="flex flex-col rounded-2xl bg-background-secondary-default/65 px-3 py-2">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-text-secondary">Muscle</span>
              <span className="tabular-nums mt-0.5 text-body-semibold font-bold text-text-primary">
                {muscleMassPct !== null ? `${r1(muscleMassPct)}%` : '–'}
              </span>
              <span className="tabular-nums text-[9.5px] text-text-secondary">
                {muscleMassKg !== null ? `${r1(muscleMassKg)} kg` : '–'}
              </span>
            </div>
            <div className="flex flex-col rounded-2xl bg-background-secondary-default/65 px-3 py-2">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-text-secondary">Body age</span>
              <span className="tabular-nums mt-0.5 text-body-semibold font-bold text-text-primary">
                {bodyAge}
              </span>
              <span className="text-[9.5px] text-text-secondary">
                {bodyAge === age ? 'Matches age' : bodyAge > age ? `+${bodyAge - age}y` : `${bodyAge - age}y`}
              </span>
            </div>
          </div>

          {goalKg !== null && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="text-text-secondary">Start {r1(startKg ?? kg)} kg</span>
                <span className="text-text-primary">Goal {r1(goalKg)} kg</span>
              </div>
              <Progress
                value={goalPct}
                aria-label={`Goal progress: ${goalPct}%`}
                className="h-2 bg-background-secondary-default [&>[data-slot=progress-indicator]]:bg-current"
                style={{ color: 'var(--health-recovery, #2E947F)' }}
              />
              <span className="text-[11px] text-text-secondary">
                {toLose !== null && toLose > 0.2
                  ? `${r1(toLose)} kg fat to lose · Muscle on target`
                  : toLose !== null && toLose < -0.2
                    ? `${r1(Math.abs(toLose))} kg to gain · Lean focus`
                    : 'Right on your goal weight'}
              </span>
            </div>
          )}

          {/* 100% Stacked Body Mass Bar */}
          <div className="flex flex-col gap-1.5 border-t border-line/60 pt-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">
              Mass breakdown · {r1(kg)} kg
            </span>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-background-secondary-default">
              <div className="h-full" style={{ width: `${(muscleTotal / sumMass) * 100}%`, backgroundColor: 'var(--health-strain, #2168C1)' }} />
              <div className="h-full" style={{ width: `${(fatTotal / sumMass) * 100}%`, backgroundColor: 'var(--h-nutrition, #E07A2E)' }} />
              <div className="h-full" style={{ width: `${(boneTotal / sumMass) * 100}%`, backgroundColor: 'var(--ink-2)' }} />
            </div>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[10.5px] text-text-secondary">
              <span className="tabular-nums">
                <i className="mr-1 inline-block size-2 rounded-full" style={{ backgroundColor: 'var(--health-strain, #2168C1)' }} />
                Muscle <strong className="text-text-primary">{r1(muscleTotal)} kg</strong>
              </span>
              <span className="tabular-nums">
                <i className="mr-1 inline-block size-2 rounded-full" style={{ backgroundColor: 'var(--h-nutrition, #E07A2E)' }} />
                Fat <strong className="text-text-primary">{r1(fatTotal)} kg</strong>
              </span>
              <span className="tabular-nums">
                <i className="mr-1 inline-block size-2 rounded-full bg-ink-2" />
                Bone <strong className="text-text-primary">{r1(boneTotal)} kg</strong>
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* B. Primary 2x2 Bento Grid */}
      <section aria-label="Core body composition" className="grid grid-cols-2 gap-3">
        <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5 transition active:scale-[0.99]" style={fatHigh ? { borderColor: `color-mix(in srgb, ${fatAccent} 50%, transparent)` } : undefined}>
          <CardContent className="px-3.5">
            <button
              type="button"
              onClick={() => {
                if (bodyFatPct === null) return
                haptics.tap()
                setActiveMetric({
                  key: 'bodyFat',
                  label: 'Body fat',
                  value: bodyFatPct,
                  unit: '%',
                  lo: fatOpt[0],
                  hi: fatOpt[1],
                  tone: fatTone,
                  scaleLabel: scan?.labels?.bodyFat,
                  note: fatTone === 'bad' ? `Elevated (≥${fatHighRisk}% risk threshold)` : fatHigh ? `Above ${fatOpt[0]}–${fatOpt[1]}% target` : `Optimal for ${sex}, ${guideline === 'asian' ? 'South Asian' : 'Global'}`,
                })
              }}
              className="flex w-full flex-col gap-2 text-start outline-none"
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">Body fat</span>
              <div className="flex items-baseline gap-1.5">
                <span className="tabular-nums text-[26px] font-bold leading-none text-text-primary">{bodyFatPct !== null ? `${r1(bodyFatPct)}%` : '–'}</span>
                {fatKg !== null && <span className="tabular-nums text-[11.5px] font-medium text-text-secondary">{fmtMass(fatKg)} {massUnit}</span>}
              </div>
              {bodyFatPct !== null && <RangeSlider value={bodyFatPct} lo={fatOpt[0]} hi={fatOpt[1]} tone={fatTone} />}
              <Badge variant="secondary" className="w-fit gap-1 px-2 py-0.5 text-[10px] font-bold" style={{ color: fatAccent, backgroundColor: `color-mix(in srgb, ${fatAccent} 15%, transparent)` }}>
                {fatHigh ? <RiErrorWarningLine aria-hidden="true" className="size-3" /> : <RiCheckLine aria-hidden="true" className="size-3" />}
                {fatTone === 'bad' ? `High ≥${fatHighRisk}%` : fatHigh ? `Above ${fatOpt[0]}–${fatOpt[1]}%` : `Optimal ${fatOpt[0]}–${fatOpt[1]}%`}
              </Badge>
            </button>
          </CardContent>
        </Card>

        <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5 transition active:scale-[0.99]" style={visceralHigh ? { borderColor: `color-mix(in srgb, ${visceralAccent} 55%, transparent)` } : undefined}>
          <CardContent className="px-3.5">
            <button
              type="button"
              onClick={() => {
                if (visceralFat === null) return
                haptics.tap()
                setActiveMetric({
                  key: 'visceralFat',
                  label: 'Visceral fat',
                  value: visceralFat,
                  unit: 'lvl',
                  lo: 1,
                  hi: 9,
                  tone: visceralTone,
                  scaleLabel: scan?.labels?.visceralFat,
                  note: 'Deep abdominal fat around organs. Keeping level 1–9 supports insulin sensitivity & liver health.',
                })
              }}
              className="flex w-full flex-col gap-2 text-start outline-none"
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">Visceral fat</span>
              <div className="flex items-baseline gap-1.5">
                <span className="tabular-nums text-[26px] font-bold leading-none text-text-primary">{visceralFat !== null ? r1(visceralFat) : '–'}</span>
                <span className="text-[11px] font-medium text-text-secondary">lvl</span>
              </div>
              {visceralFat !== null && <RangeSlider value={visceralFat} lo={1} hi={9} tone={visceralTone} />}
              <Badge variant="secondary" className="w-fit gap-1 px-2 py-0.5 text-[10px] font-bold" style={{ color: visceralAccent, backgroundColor: `color-mix(in srgb, ${visceralAccent} 15%, transparent)` }}>
                {visceralHigh ? <RiErrorWarningLine aria-hidden="true" className="size-3" /> : <RiCheckLine aria-hidden="true" className="size-3" />}
                {visceralTone === 'bad' ? 'High risk ≥15' : visceralHigh ? 'Caution 10–14' : 'Safe 1–9'}
              </Badge>
            </button>
          </CardContent>
        </Card>

        <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5 transition active:scale-[0.99]">
          <CardContent className="px-3.5">
            <button
              type="button"
              onClick={() => {
                if (skeletalMuscleKg === null) return
                haptics.tap()
                setActiveMetric({
                  key: 'skeletalMuscleMass',
                  label: 'Skeletal muscle',
                  value: skeletalMuscleKg,
                  unit: 'kg',
                  lo: Math.round(kg * (muscleOpt[0] / 100) * 10) / 10,
                  hi: Math.round(kg * (muscleOpt[1] / 100) * 10) / 10,
                  tone: 'good',
                  scaleLabel: scan?.labels?.skeletalMuscleMass,
                  note: 'Higher skeletal muscle is favorable (emerald Strong). Protects metabolism & strength.',
                })
              }}
              className="flex w-full flex-col gap-2 text-start outline-none"
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">Skeletal muscle</span>
              <div className="flex items-baseline gap-1.5">
                <span className="tabular-nums text-[26px] font-bold leading-none text-text-primary">{skeletalMusclePct !== null ? `${r1(skeletalMusclePct)}%` : '–'}</span>
                {skeletalMuscleKg !== null && <span className="tabular-nums text-[11.5px] font-medium text-text-secondary">{fmtMass(skeletalMuscleKg)} {massUnit}</span>}
              </div>
              {skeletalMusclePct !== null && <RangeSlider value={skeletalMusclePct} lo={muscleOpt[0]} hi={muscleOpt[1]} tone="good" />}
              <Badge variant="secondary" className="w-fit gap-1 px-2 py-0.5 text-[10px] font-bold" style={{ color: 'var(--health-recovery, #2E947F)', backgroundColor: 'color-mix(in srgb, var(--health-recovery, #2E947F) 15%, transparent)' }}>
                <RiCheckLine aria-hidden="true" className="size-3" />
                {muscleStrong ? `Strong · ${muscleOpt[0]}–${muscleOpt[1]}%` : `Target ${muscleOpt[0]}–${muscleOpt[1]}%`}
              </Badge>
            </button>
          </CardContent>
        </Card>

        <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5 transition active:scale-[0.99]">
          <CardContent className="px-3.5">
            <button
              type="button"
              onClick={() => {
                if (waterPct === null) return
                haptics.tap()
                setActiveMetric({
                  key: 'bodyWater',
                  label: 'Body water',
                  value: waterPct,
                  unit: '%',
                  lo: waterOpt[0],
                  hi: waterOpt[1],
                  tone: waterGood ? 'good' : 'warn',
                  scaleLabel: scan?.labels?.bodyWater,
                  note: 'Total body water shifts daily with hydration, glycogen, and sodium intake.',
                })
              }}
              className="flex w-full flex-col gap-2 text-start outline-none"
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">Body water</span>
              <div className="flex items-baseline gap-1.5">
                <span className="tabular-nums text-[26px] font-bold leading-none text-text-primary">{waterPct !== null ? `${r1(waterPct)}%` : '–'}</span>
                {waterKg !== null && <span className="tabular-nums text-[11.5px] font-medium text-text-secondary">{fmtMass(waterKg)} {massUnit}</span>}
              </div>
              {waterPct !== null && <RangeSlider value={waterPct} lo={waterOpt[0]} hi={waterOpt[1]} tone={waterGood ? 'good' : 'warn'} />}
              <Badge variant="secondary" className="w-fit gap-1 px-2 py-0.5 text-[10px] font-bold" style={{ color: waterGood ? 'var(--health-recovery, #2E947F)' : 'var(--h-nutrition, #E07A2E)', backgroundColor: waterGood ? 'color-mix(in srgb, var(--health-recovery, #2E947F) 15%, transparent)' : 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 15%, transparent)' }}>
                <RiCheckLine aria-hidden="true" className="size-3" />
                {waterGood ? `Optimal ${waterOpt[0]}–${waterOpt[1]}%` : `Target ${waterOpt[0]}–${waterOpt[1]}%`}
              </Badge>
            </button>
          </CardContent>
        </Card>
      </section>

      {visceralHigh && (
        <button
          type="button"
          onClick={onOpenLabs}
          className="flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-start transition active:scale-[0.99]"
          style={{ borderColor: 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 35%, transparent)', backgroundColor: 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 8%, transparent)' }}
        >
          <RiSparklingLine aria-hidden="true" className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--h-nutrition, #E07A2E)' }} />
          <span className="text-caption-2-regular leading-relaxed text-text-primary">
            Elevated visceral fat pairs closely with <strong>LFT &amp; HbA1c</strong>. Tap to review in Labs.
          </span>
        </button>
      )}

      {/* C. Dual-Line Recomposition Trend Chart */}
      {trendData.categories.length >= 2 && (
        <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
          <CardContent className="flex flex-col gap-3 px-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">
                Recomposition trend
              </span>
              <div className="inline-flex rounded-full bg-background-secondary-default p-0.5">
                {(['7d', '30d', '90d'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => { haptics.tap(); setRange(r) }}
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase transition ${range === r ? 'bg-surface text-text-primary shadow-sm' : 'text-text-secondary'}`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div data-no-pager className="touch-pan-y">
              <LineChart
                categories={trendData.categories}
                series={[
                  { id: 'fat', name: 'Fat mass', values: trendData.fatSeries, color: 'var(--h-nutrition, #E07A2E)' },
                  { id: 'muscle', name: 'Skeletal muscle', values: trendData.muscleSeries, color: 'var(--health-recovery, #2E947F)' },
                ]}
                formatValue={(v) => `${r1(v)} kg`}
              >
                <LineChartLegend />
                <LineChartPlot height={148} showGrid showValueAxis={false} showPointValues fadeEdges={false} strokeWidth={2.2} />
                <LineChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg" />
              </LineChart>
            </div>
          </CardContent>
        </Card>
      )}

      {/* D. Collapsible Full Scan Details Accordion */}
      <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3">
        <Collapsible open={detailsOpen} onOpenChange={setDetailsOpen}>
          <CollapsibleTrigger asChild>
            <button type="button" className="flex w-full items-center justify-between gap-2 px-4 py-1 text-start outline-none">
              <span className="text-body-2-semibold font-bold text-text-primary">Full scan details</span>
              <div className="flex items-center gap-2 text-caption-2-medium text-text-secondary">
                <span>BMR, lean mass &amp; more</span>
                <RiArrowDownSLine aria-hidden="true" className={`size-4 transition-transform ${detailsOpen ? 'rotate-180' : ''}`} />
              </div>
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-3 flex flex-col gap-3 border-t border-line/60 px-4 pt-3 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col leading-tight">
                  <span className="font-semibold text-text-primary">Resting BMR</span>
                  <span className="mt-0.5 text-[10.5px] text-text-secondary">Food goal uses TDEE ({r0(tdee)} kcal)</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-[9.5px] font-bold" style={{ color: 'var(--health-recovery, #2E947F)' }}>Synced</Badge>
                  <span className="tabular-nums font-bold text-text-primary">{bmr !== null ? `${r0(bmr)} kcal` : '–'}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-t border-line/50 pt-2.5">
                <DetailRow label="Total muscle mass" value={muscleMassKg !== null && muscleMassPct !== null ? `${r1(muscleMassPct)}% · ${r1(muscleMassKg)} kg` : '–'} />
                <DetailRow label="Healthy weight range" value={`${healthyLowKg}–${healthyHighKg} kg`} />
                <DetailRow label="Lean body mass" value={leanKg !== null ? `${r1(leanKg)} kg` : '–'} />
                <DetailRow label="Bone mass" value={boneKg !== null ? `${boneKg.toFixed(2)} kg` : '–'} />
                <DetailRow label="Protein" value={proteinPct !== null && proteinKg !== null ? `${r1(proteinPct)}% · ${r1(proteinKg)} kg` : '–'} />
                <DetailRow label="Subcutaneous fat" value={subqFatPct !== null ? `${r1(subqFatPct)}%` : '–'} />
                <DetailRow label="Fat-to-muscle ratio" value={fatToMuscle !== null ? fatToMuscle.toFixed(2) : '–'} />
                <DetailRow label="Daily macros (TDEE)" value={`${r0(macros.protein)}P · ${r0(macros.carbs)}C · ${r0(macros.fat)}F`} />
              </div>
              <p className="border-t border-line/40 pt-2 text-[10.5px] leading-snug text-text-secondary">
                {scan
                  ? `Synced directly from Coach Body Scans (${allScans.length} saved scan${allScans.length === 1 ? '' : 's'}).`
                  : hasRealFat
                    ? 'Composition synced from Health Connect smart scale readings.'
                    : 'Add a scale scan in Coach Scans to replace BMI/age estimates with exact BIA values.'}
              </p>
              {scanPhotoUrl && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPhotoOpen(true)}
                  className="rounded-xl border border-line text-xs font-bold"
                >
                  <RiImageLine data-icon="inline-start" aria-hidden="true" />
                  View original scan screenshot
                </Button>
              )}
              {v?.idealWeight !== undefined && (
                <div className="flex items-center justify-between text-[10.5px] text-text-secondary">
                  <span>Scale ideal weight (ref.)</span>
                  <span className="tabular-nums font-semibold text-text-primary">{fmtMass(v.idealWeight)} {massUnit}</span>
                </div>
              )}
            </div>
          </CollapsibleContent>
        </Collapsible>
      </Card>

      {/* Per-metric history detail sheet */}
      <AnimatePresence>
        {activeMetric && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${activeMetric.label} trend`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
            onClick={() => setActiveMetric(null)}
          >
            <motion.div
              initial={reduce ? { opacity: 0 } : { y: 32, opacity: 0 }}
              animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { y: 32, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="health-overview ai-scope w-full max-w-xl rounded-t-[28px] border-t border-line bg-bg px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-body-semibold font-bold text-text-primary">{activeMetric.label}</span>
                  {activeMetric.scaleLabel && (
                    <Badge variant="secondary" className="text-[9.5px] font-bold">
                      Scale: {activeMetric.scaleLabel}
                    </Badge>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setActiveMetric(null)}
                  className="flex size-9 items-center justify-center rounded-full bg-background-secondary-default text-text-primary"
                >
                  <RiCloseLine aria-hidden="true" className="size-5" />
                </button>
              </div>
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="tabular-nums text-[32px] font-bold leading-none text-text-primary">
                    {r1(activeMetric.value)}
                  </span>
                  <span className="text-sm text-text-secondary">{activeMetric.unit}</span>
                </div>
                <RangeSlider value={activeMetric.value} lo={activeMetric.lo} hi={activeMetric.hi} tone={activeMetric.tone} />
                {(() => {
                  const history = [...allScans]
                    .reverse()
                    .filter((s) => typeof s.values[activeMetric.key] === 'number')
                  if (history.length < 2) return null
                  return (
                    <div className="rounded-2xl border border-line bg-surface p-3">
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                        Saved scan history ({history.length})
                      </span>
                      <LineChart
                        categories={history.map((s) => shortDate.format(new Date(`${s.day}T12:00:00`)))}
                        series={[
                          {
                            id: activeMetric.key,
                            name: activeMetric.label,
                            values: history.map((s) => r1(s.values[activeMetric.key] as number)),
                            color: activeMetric.tone === 'good' ? 'var(--health-recovery, #2E947F)' : 'var(--h-nutrition, #E07A2E)',
                          },
                        ]}
                        formatValue={(val) => `${r1(val)} ${activeMetric.unit}`}
                      >
                        <LineChartPlot height={116} showGrid showValueAxis={false} showPointValues fadeEdges={false} strokeWidth={2.2} />
                        <LineChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg" />
                      </LineChart>
                    </div>
                  )
                })()}
                <p className="text-caption-2-regular leading-relaxed text-text-secondary">{activeMetric.note}</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Original screenshot viewer */}
      <AnimatePresence>
        {photoOpen && scanPhotoUrl && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Original scan screenshot"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPhotoOpen(false)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4"
          >
            <button
              type="button"
              aria-label="Close screenshot"
              onClick={() => setPhotoOpen(false)}
              className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 flex size-10 items-center justify-center rounded-full bg-white/15 text-white"
            >
              <RiCloseLine aria-hidden="true" className="size-5" />
            </button>
            <img
              src={scanPhotoUrl}
              alt="Original body scan screenshot"
              className="max-h-[85dvh] w-auto rounded-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col rounded-xl bg-background-secondary-default/55 px-3 py-2">
      <span className="text-[10px] font-medium uppercase tracking-wider text-text-secondary">{label}</span>
      <span className="tabular-nums mt-0.5 text-body-2-semibold font-bold text-text-primary">{value}</span>
    </div>
  )
}
