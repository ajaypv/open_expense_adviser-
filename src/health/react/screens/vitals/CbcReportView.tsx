/**
 * Complete Blood Count (CBC) structured clinical viewer:
 * - Dynamic Age + Sex Reference Range Engine (Male, Female, Pregnant, Child/Infant)
 *   plus Lab Printed Range vs Age/Sex Standard toggle
 * - Top Summary Banner (Optimal vs Elevated counts, plain-English synthesis, filter toggle)
 * - 3 Logical Clinical Cards:
 *   1. Oxygen & Red Blood Cells (Hemoglobin, PCV/Hematocrit pinned at top, RBC Count, MCV/MCH/MCHC)
 *   2. Immunity & White Blood Cells (Total WBC + 100% Stacked Differential Bar + auto ANC)
 *   3. Clotting & Platelets (Indian unit normalization: Lakhs/µL ↔ k/µL)
 * - Tap-to-expand Biomarker Detail Sheet (3-zone gauge, LineChart trend, wearable link, doctor questions)
 */
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  RiArrowLeftLine,
  RiCheckLine,
  RiCloseLine,
  RiDropLine,
  RiErrorWarningLine,
  RiHeartPulseLine,
  RiShieldCheckLine,
  RiSparklingLine,
  RiUploadCloud2Line,
} from '@remixicon/react'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import {
  cbcVersion,
  getLatestCbcReport,
  onCbcReports,
  parseCbcPdfFile,
  saveCbcReport,
  type CbcMarkerId,
} from '../../../data/cbcParser'
import type { AppData } from '../../../data/health'
import { myAge } from '../../../data/profile'
import { vitals } from '../../../data/vitals'
import { RangeSlider } from './RangeSlider'

export type DemoProfile = 'male' | 'female' | 'pregnant' | 'child'
type RangeSource = 'lab' | 'standard'

interface RangePair {
  lo: number
  hi: number
}

interface CbcMarker {
  id: string
  name: string
  subtitle?: string
  value: number
  unit: string
  rawUnitNote?: string
  labRange: RangePair
  stdRanges: Record<DemoProfile, RangePair>
  history?: { date: string; value: number }[]
  whatItMeasures: string
  doctorQuestions: string[]
}

const PROFILE_LABELS: Record<DemoProfile, string> = {
  male: 'Male',
  female: 'Female',
  pregnant: 'Pregnant',
  child: 'Child / Infant',
}

const CBC_MARKERS: CbcMarker[] = [
  {
    id: 'hb',
    name: 'Hemoglobin (Hb)',
    subtitle: 'Oxygen-carrying protein in red cells',
    value: 18.9,
    unit: 'g/dL',
    rawUnitNote: 'Normalized from gm%',
    labRange: { lo: 13.0, hi: 18.0 },
    stdRanges: {
      male: { lo: 13.5, hi: 17.5 },
      female: { lo: 12.0, hi: 15.5 },
      pregnant: { lo: 11.0, hi: 14.5 },
      child: { lo: 11.0, hi: 14.0 },
    },
    history: [
      { date: 'May 26', value: 16.8 },
      { date: 'Nov 26', value: 17.9 },
      { date: 'Dec 26', value: 18.9 },
    ],
    whatItMeasures:
      'Hemoglobin carries oxygen from your lungs to muscles and organs. Elevated values alongside Hematocrit can occur with dehydration, high altitude, smoking, or increased red cell production.',
    doctorQuestions: [
      'Could low hydration before the blood draw explain Hb 18.9 and PCV 55.1%?',
      'Should I repeat a hydrated fasting CBC in 4–6 weeks?',
    ],
  },
  {
    id: 'pcv',
    name: 'P.C.V. (Hematocrit)',
    subtitle: 'Share of blood volume made of red cells',
    value: 55.1,
    unit: '%',
    labRange: { lo: 39, hi: 54 },
    stdRanges: {
      male: { lo: 38.8, hi: 50.0 },
      female: { lo: 35.5, hi: 44.9 },
      pregnant: { lo: 33.0, hi: 41.0 },
      child: { lo: 33.0, hi: 42.0 },
    },
    history: [
      { date: 'May 26', value: 49.4 },
      { date: 'Nov 26', value: 52.8 },
      { date: 'Dec 26', value: 55.1 },
    ],
    whatItMeasures:
      'Packed Cell Volume (PCV) tracks the proportion of red blood cells in your blood. It usually rises and falls in lockstep with Hemoglobin.',
    doctorQuestions: [
      'Since both PCV and Hb rose together, is hemoconcentration likely?',
      'Do you recommend checking serum erythropoietin or iron studies?',
    ],
  },
  {
    id: 'rbc',
    name: 'RBC Count',
    subtitle: 'Total red blood cells per volume',
    value: 5.99,
    unit: 'M/µL',
    rawUnitNote: 'million/cmm',
    labRange: { lo: 4.6, hi: 7.0 },
    stdRanges: {
      male: { lo: 4.5, hi: 5.9 },
      female: { lo: 4.0, hi: 5.2 },
      pregnant: { lo: 3.8, hi: 5.0 },
      child: { lo: 3.9, hi: 5.3 },
    },
    whatItMeasures:
      'Measures how many red blood cells are circulating. At 5.99 M/µL, it sits near the upper edge of standard adult male references.',
    doctorQuestions: ['Does an upper-edge RBC count align with my Hb and PCV?'],
  },
  {
    id: 'mcv',
    name: 'MCV',
    subtitle: 'Average red cell size',
    value: 91.9,
    unit: 'fL',
    labRange: { lo: 78, hi: 94 },
    stdRanges: {
      male: { lo: 80, hi: 100 },
      female: { lo: 80, hi: 100 },
      pregnant: { lo: 80, hi: 100 },
      child: { lo: 75, hi: 87 },
    },
    whatItMeasures: 'Mean Corpuscular Volume reflects the average size of your red blood cells.',
    doctorQuestions: ['Are my red cell indices balanced with iron and B12 levels?'],
  },
  {
    id: 'mch',
    name: 'MCH',
    subtitle: 'Average Hb per red cell',
    value: 31.6,
    unit: 'pg',
    labRange: { lo: 27, hi: 32 },
    stdRanges: {
      male: { lo: 27, hi: 33 },
      female: { lo: 27, hi: 33 },
      pregnant: { lo: 27, hi: 33 },
      child: { lo: 25, hi: 31 },
    },
    whatItMeasures: 'Mean Corpuscular Hemoglobin indicates the average hemoglobin amount inside a single red cell.',
    doctorQuestions: ['Is my MCH ideal for my current energy levels?'],
  },
  {
    id: 'mchc',
    name: 'MCHC',
    subtitle: 'Hb concentration in red cells',
    value: 34.3,
    unit: 'g/dL',
    labRange: { lo: 30, hi: 36 },
    stdRanges: {
      male: { lo: 32, hi: 36 },
      female: { lo: 32, hi: 36 },
      pregnant: { lo: 32, hi: 36 },
      child: { lo: 32, hi: 36 },
    },
    whatItMeasures: 'Measures how tightly hemoglobin is packed inside your red blood cells.',
    doctorQuestions: ['Does MCHC rule out dilution issues?'],
  },
  {
    id: 'wbc',
    name: 'Total WBC Count',
    subtitle: 'Primary immune defense cells',
    value: 8800,
    unit: 'cells/µL',
    labRange: { lo: 4000, hi: 11000 },
    stdRanges: {
      male: { lo: 4000, hi: 11000 },
      female: { lo: 4000, hi: 11000 },
      pregnant: { lo: 5600, hi: 16900 },
      child: { lo: 6000, hi: 17500 },
    },
    whatItMeasures: 'White blood cells protect the body against infection and inflammation.',
    doctorQuestions: ['Is my WBC count calm with no signs of active infection?'],
  },
  {
    id: 'plt',
    name: 'Platelet Count',
    subtitle: '237k /µL · Blood clotting cells',
    value: 2.37,
    unit: 'Lakhs/µL',
    rawUnitNote: 'Normalized to 237,000 /µL',
    labRange: { lo: 1.5, hi: 5.0 },
    stdRanges: {
      male: { lo: 1.5, hi: 4.5 },
      female: { lo: 1.5, hi: 4.5 },
      pregnant: { lo: 1.3, hi: 4.5 },
      child: { lo: 1.5, hi: 4.5 },
    },
    whatItMeasures: 'Platelets help stop bleeding by forming clots when blood vessels are injured.',
    doctorQuestions: ['Are my platelets well within a safe clotting range?'],
  },
]

const DIFFERENTIAL = [
  { id: 'neut', label: 'Neutrophils', pct: 61, color: 'var(--health-strain, #2168C1)' },
  { id: 'lymph', label: 'Lymphocytes', pct: 35, color: 'var(--health-recovery, #2E947F)' },
  { id: 'eos', label: 'Eosinophils', pct: 3, color: 'var(--h-nutrition, #E07A2E)' },
  { id: 'mono', label: 'Monocytes', pct: 1, color: 'var(--health-sleep, #A75D33)' },
  { id: 'baso', label: 'Basophils', pct: 0, color: 'var(--ink-2)' },
]

function evalStatus(val: number, range: RangePair): 'optimal' | 'high' | 'low' {
  if (val > range.hi) return 'high'
  if (val < range.lo) return 'low'
  return 'optimal'
}

export function CbcReportView({
  data,
  onClose,
}: {
  data: AppData | null
  onClose: () => void
}) {
  const reduce = useReducedMotion() ?? false
  useSyncExternalStore(onCbcReports, cbcVersion)
  const latestReport = getLatestCbcReport()
  const fileRef = useRef<HTMLInputElement>(null)
  const [parsing, setParsing] = useState(false)
  const age = myAge() ?? 24
  const [profile, setProfile] = useState<DemoProfile>(latestReport?.sex ?? 'male')
  const [rangeSrc, setRangeSrc] = useState<RangeSource>('lab')
  const [profileMenu, setProfileMenu] = useState(false)
  const [filter, setFilter] = useState<'all' | 'out'>('all')
  const [selected, setSelected] = useState<CbcMarker | null>(null)

  // Overlay real locally parsed PDF markers over the defaults
  const liveMarkers = useMemo(() => {
    if (!latestReport) return CBC_MARKERS
    return CBC_MARKERS.map((m) => {
      const p = latestReport.markers[m.id as CbcMarkerId]
      if (!p) return m
      return {
        ...m,
        value: p.value,
        rawUnitNote: p.rawUnit ?? m.rawUnitNote,
        labRange: p.lo !== undefined && p.hi !== undefined ? { lo: p.lo, hi: p.hi } : m.labRange,
      }
    })
  }, [latestReport])

  const liveDiff = useMemo(() => {
    if (!latestReport) return DIFFERENTIAL
    return DIFFERENTIAL.map((d) => {
      const p = latestReport.markers[d.id as CbcMarkerId]
      return p ? { ...d, pct: Math.round(p.value) } : d
    })
  }, [latestReport])

  const handleImportPdf = async (file: File | undefined) => {
    if (!file) return
    setParsing(true)
    try {
      const report = await parseCbcPdfFile(file)
      if (report.markerCount === 0) {
        toast('No CBC values found in this PDF (is it a scanned image?)')
        return
      }
      saveCbcReport(report)
      if (report.sex) setProfile(report.sex)
      haptics.success()
      toast(`Extracted ${report.markerCount} CBC markers locally`)
    } catch (e) {
      toast(`Could not read PDF: ${e instanceof Error ? e.message : 'unknown error'}`)
    } finally {
      setParsing(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const activeRange = (m: CbcMarker) => (rangeSrc === 'lab' ? m.labRange : m.stdRanges[profile])

  const counts = useMemo(() => {
    let out = 0
    for (const m of liveMarkers) {
      if (evalStatus(m.value, activeRange(m)) !== 'optimal') out++
    }
    const total = 13
    return { total, out, optimal: total - out }
  }, [liveMarkers, profile, rangeSrc])

  const redCells = liveMarkers.filter((m) => ['hb', 'pcv', 'rbc', 'mcv', 'mch', 'mchc'].includes(m.id))
  const wbc = liveMarkers.find((m) => m.id === 'wbc')!
  const plt = liveMarkers.find((m) => m.id === 'plt')!
  const neutPct = liveDiff.find((d) => d.id === 'neut')?.pct ?? 61
  const anc = Math.round(wbc.value * (neutPct / 100))

  const rhr = useMemo(() => (data ? vitals(data).find((v) => v.id === 'resting') : undefined), [data])

  const visibleRed = filter === 'out' ? redCells.filter((m) => evalStatus(m.value, activeRange(m)) !== 'optimal') : redCells

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Complete Blood Count report"
      initial={reduce ? { opacity: 0 } : { y: 20, opacity: 0 }}
      animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { y: 20, opacity: 0 }}
      transition={{ duration: reduce ? 0 : 0.22 }}
      className="health-overview ai-scope fixed inset-0 z-50 flex h-dvh w-full flex-col bg-bg text-ink"
    >
      {/* Top sticky header */}
      <header className="shrink-0 border-b border-line bg-bg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Back to Labs"
            onClick={onClose}
            className="flex size-10 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]"
          >
            <RiArrowLeftLine aria-hidden="true" className="size-5" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col items-center text-center">
            <span className="text-body-semibold font-bold text-text-primary">CBC · Complete Blood Count</span>
            <span className="truncate text-[10.5px] text-text-secondary">
              {latestReport?.reportDate ?? '21/Dec/2026'} · {latestReport?.labName ?? 'Wellcheck Diagnostics'}
            </span>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => void handleImportPdf(e.currentTarget.files?.[0])}
          />
          <button
            type="button"
            disabled={parsing}
            aria-label="Import CBC PDF locally"
            onClick={() => fileRef.current?.click()}
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] transition active:scale-95 disabled:opacity-50"
          >
            <RiUploadCloud2Line aria-hidden="true" className="size-4.5" />
          </button>
        </div>

        {/* Sticky Demographic Context Pill */}
        <div className="mt-2.5 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setProfileMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-semibold text-text-primary"
          >
            <span>
              Ranges: {PROFILE_LABELS[profile]} · {age}y · {rangeSrc === 'lab' ? 'Lab Ref' : 'Age/Sex Std'} ▾
            </span>
          </button>
        </div>

        <AnimatePresence>
          {profileMenu && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="mt-2.5 flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
                <div className="grid grid-cols-4 gap-1.5">
                  {(['male', 'female', 'pregnant', 'child'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        haptics.tap()
                        setProfile(p)
                      }}
                      className={`rounded-lg px-2 py-1.5 text-[10.5px] font-bold transition ${
                        profile === p ? 'bg-btn text-btn-ink' : 'bg-background-secondary-default text-text-secondary'
                      }`}
                    >
                      {p === 'child' ? 'Child' : PROFILE_LABELS[p]}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRangeSrc('lab')}
                    className={`rounded-lg px-2 py-1.5 text-[10.5px] font-bold ${
                      rangeSrc === 'lab' ? 'bg-background-secondary-default text-text-primary' : 'text-text-secondary'
                    }`}
                  >
                    Lab printed range
                  </button>
                  <button
                    type="button"
                    onClick={() => setRangeSrc('standard')}
                    className={`rounded-lg px-2 py-1.5 text-[10.5px] font-bold ${
                      rangeSrc === 'standard' ? 'bg-background-secondary-default text-text-primary' : 'text-text-secondary'
                    }`}
                  >
                    Age/Sex standard
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-xl flex-col gap-3.5">
          {/* A. Top Summary Banner */}
          <Card
            className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4"
            style={
              counts.out > 0
                ? { borderColor: 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 50%, transparent)' }
                : undefined
            }
          >
            <CardContent className="flex flex-col gap-2.5 px-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-body-semibold font-bold text-text-primary">
                  {counts.optimal} of {counts.total} within range
                </span>
                <Badge
                  variant="secondary"
                  className="gap-1 text-[10.5px] font-bold"
                  style={{
                    color: counts.out > 0 ? 'var(--h-nutrition, #E07A2E)' : 'var(--health-recovery, #2E947F)',
                    backgroundColor:
                      counts.out > 0
                        ? 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 16%, transparent)'
                        : 'color-mix(in srgb, var(--health-recovery, #2E947F) 16%, transparent)',
                  }}
                >
                  {counts.out > 0 ? <RiErrorWarningLine aria-hidden="true" className="size-3" /> : <RiCheckLine aria-hidden="true" className="size-3" />}
                  {counts.out > 0 ? `${counts.out} Elevated` : 'All optimal'}
                </Badge>
              </div>
              <p className="text-caption-2-regular leading-relaxed text-text-secondary">
                Hemoglobin (18.9 g/dL) and Hematocrit/PCV (55.1%) are slightly above the adult male limit (18.0 &amp; 54%). Common causes include dehydration, high altitude, smoking, or increased red cell production — worth reviewing with your doctor.
              </p>
              <div className="flex items-center gap-1.5 pt-1">
                <Button
                  variant={filter === 'all' ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setFilter('all')}
                  className="h-8 rounded-full px-3 text-[11px] font-bold"
                >
                  All (13)
                </Button>
                <Button
                  variant={filter === 'out' ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setFilter('out')}
                  className="h-8 rounded-full px-3 text-[11px] font-bold"
                >
                  Out of range ({counts.out})
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Card 1: Oxygen & Red Blood Cells */}
          <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
            <CardContent className="flex flex-col gap-3 px-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RiDropLine aria-hidden="true" className="size-4" style={{ color: 'var(--h-nutrition, #E07A2E)' }} />
                  <span className="text-xs font-bold uppercase tracking-[0.12em] text-text-primary">
                    Oxygen &amp; Red Blood Cells
                  </span>
                </div>
                <Badge variant="secondary" className="text-[10px] font-bold">
                  {visibleRed.length} shown
                </Badge>
              </div>

              <div className="flex flex-col gap-2.5">
                {visibleRed.map((m) => {
                  const rng = activeRange(m)
                  const st = evalStatus(m.value, rng)
                  const flagged = st !== 'optimal'
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        haptics.tap()
                        setSelected(m)
                      }}
                      className="flex flex-col gap-1.5 rounded-2xl border p-3 text-start transition active:scale-[0.99]"
                      style={{
                        borderColor: flagged
                          ? 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 55%, transparent)'
                          : 'var(--ring)',
                        backgroundColor: flagged
                          ? 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 6%, transparent)'
                          : 'transparent',
                      }}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex min-w-0 flex-col">
                          <span className="text-body-2-semibold font-bold text-text-primary">
                            {m.name}{flagged ? '*' : ''}
                          </span>
                          {m.subtitle && (
                            <span className="truncate text-[10.5px] text-text-secondary">{m.subtitle}</span>
                          )}
                        </div>
                        <span
                          className="tabular-nums shrink-0 text-body-semibold font-bold"
                          style={{ color: flagged ? 'var(--h-nutrition, #E07A2E)' : 'var(--health-recovery, #2E947F)' }}
                        >
                          {m.value} <span className="text-[11px] font-normal text-text-secondary">{m.unit}</span>
                        </span>
                      </div>
                      <RangeSlider value={m.value} lo={rng.lo} hi={rng.hi} tone={flagged ? 'warn' : 'good'} />
                      <div className="flex items-center justify-between text-[10px] text-text-secondary">
                        <span className="tabular-nums">Ref: {rng.lo} – {rng.hi} {m.unit}</span>
                        {m.rawUnitNote && <span>{m.rawUnitNote}</span>}
                      </div>
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Immunity & White Blood Cells */}
          {filter === 'all' && (
            <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
              <CardContent className="flex flex-col gap-3 px-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RiShieldCheckLine aria-hidden="true" className="size-4" style={{ color: 'var(--health-recovery, #2E947F)' }} />
                    <span className="text-xs font-bold uppercase tracking-[0.12em] text-text-primary">
                      Immunity &amp; White Blood Cells
                    </span>
                  </div>
                  <Badge variant="secondary" className="text-[10px] font-bold" style={{ color: 'var(--health-recovery, #2E947F)' }}>
                    Optimal
                  </Badge>
                </div>

                {/* Total WBC slider */}
                <button
                  type="button"
                  onClick={() => setSelected(wbc)}
                  className="flex flex-col gap-1.5 rounded-2xl border border-line p-3 text-start"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-body-2-semibold font-bold text-text-primary">Total WBC Count</span>
                    <span className="tabular-nums text-body-semibold font-bold" style={{ color: 'var(--health-recovery, #2E947F)' }}>
                      {wbc.value.toLocaleString()} <span className="text-[11px] font-normal text-text-secondary">{wbc.unit}</span>
                    </span>
                  </div>
                  <RangeSlider value={wbc.value} lo={activeRange(wbc).lo} hi={activeRange(wbc).hi} tone="good" />
                  <div className="flex items-center justify-between text-[10px] text-text-secondary">
                    <span className="tabular-nums">Ref: {activeRange(wbc).lo.toLocaleString()} – {activeRange(wbc).hi.toLocaleString()}</span>
                    <span className="tabular-nums">ANC ≈ {anc.toLocaleString()} /µL</span>
                  </div>
                </button>

                {/* 100% Stacked Differential Bar */}
                <div className="flex flex-col gap-2 pt-1">
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">
                    Differential count · 100%
                  </span>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-background-secondary-default">
                    {liveDiff.filter((d) => d.pct > 0).map((d) => (
                      <div key={d.id} className="h-full" style={{ width: `${d.pct}%`, backgroundColor: d.color }} />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {liveDiff.map((d) => (
                      <span
                        key={d.id}
                        className="tabular-nums inline-flex items-center gap-1 rounded-full bg-background-secondary-default px-2.5 py-0.5 text-[10.5px] font-semibold text-text-primary"
                      >
                        <i className="size-1.5 rounded-full" style={{ backgroundColor: d.color }} />
                        {d.label} {d.pct}%
                      </span>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Card 3: Clotting & Platelets */}
          {filter === 'all' && (
            <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
              <CardContent className="flex flex-col gap-2.5 px-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RiHeartPulseLine aria-hidden="true" className="size-4" style={{ color: 'var(--health-strain, #2168C1)' }} />
                    <span className="text-xs font-bold uppercase tracking-[0.12em] text-text-primary">
                      Clotting &amp; Platelets
                    </span>
                  </div>
                  <Badge variant="secondary" className="text-[10px] font-bold" style={{ color: 'var(--health-recovery, #2E947F)' }}>
                    Optimal
                  </Badge>
                </div>

                <button
                  type="button"
                  onClick={() => setSelected(plt)}
                  className="flex flex-col gap-1.5 rounded-2xl border border-line p-3 text-start"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-body-2-semibold font-bold text-text-primary">Platelet Count</span>
                      <span className="text-[10.5px] text-text-secondary">237,000 /µL · 237 × 10³/µL</span>
                    </div>
                    <span className="tabular-nums text-body-semibold font-bold" style={{ color: 'var(--health-recovery, #2E947F)' }}>
                      {plt.value} <span className="text-[11px] font-normal text-text-secondary">Lakhs/µL</span>
                    </span>
                  </div>
                  <RangeSlider value={plt.value} lo={activeRange(plt).lo} hi={activeRange(plt).hi} tone="good" />
                  <span className="tabular-nums text-[10px] text-text-secondary">
                    Ref: {activeRange(plt).lo} – {activeRange(plt).hi} Lakhs/µL
                  </span>
                </button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Biomarker Detail Bottom Sheet */}
      <AnimatePresence>
        {selected && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${selected.name} details`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55"
            onClick={() => setSelected(null)}
          >
            <motion.div
              initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
              animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl rounded-t-[28px] border-t border-line bg-bg px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-body-semibold font-bold text-text-primary">{selected.name}</span>
                <button
                  type="button"
                  aria-label="Close detail"
                  onClick={() => setSelected(null)}
                  className="flex size-9 items-center justify-center rounded-full bg-background-secondary-default text-text-primary"
                >
                  <RiCloseLine aria-hidden="true" className="size-5" />
                </button>
              </div>

              <div className="flex flex-col gap-3">
                <div className="flex items-baseline gap-2">
                  <span
                    className="tabular-nums text-[32px] font-bold leading-none"
                    style={{
                      color:
                        evalStatus(selected.value, activeRange(selected)) === 'optimal'
                          ? 'var(--health-recovery, #2E947F)'
                          : 'var(--h-nutrition, #E07A2E)',
                    }}
                  >
                    {selected.value}
                  </span>
                  <span className="text-sm text-text-secondary">{selected.unit}</span>
                </div>

                <RangeSlider
                  value={selected.value}
                  lo={activeRange(selected).lo}
                  hi={activeRange(selected).hi}
                  tone={evalStatus(selected.value, activeRange(selected)) === 'optimal' ? 'good' : 'warn'}
                />
                <div className="flex justify-between text-[10.5px] text-text-secondary">
                  <span>Low (&lt;{activeRange(selected).lo})</span>
                  <span>Normal ({activeRange(selected).lo}–{activeRange(selected).hi})</span>
                  <span>High (&gt;{activeRange(selected).hi})</span>
                </div>

                {selected.history && selected.history.length >= 2 && (
                  <div className="rounded-2xl border border-line bg-surface p-3">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                      Multi-date trend
                    </span>
                    <LineChart
                      categories={selected.history.map((h) => h.date)}
                      series={[
                        {
                          id: selected.id,
                          name: selected.name,
                          values: selected.history.map((h) => h.value),
                          color: 'var(--h-nutrition, #E07A2E)',
                        },
                      ]}
                      formatValue={(v) => `${v} ${selected.unit}`}
                    >
                      <LineChartPlot height={92} showGrid strokeWidth={2.2} />
                      <LineChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg" />
                    </LineChart>
                  </div>
                )}

                {selected.id === 'hb' && rhr && (
                  <div
                    className="flex items-start gap-2 rounded-2xl border px-3 py-2.5 text-[11.5px]"
                    style={{
                      borderColor: 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 35%, transparent)',
                      backgroundColor: 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 8%, transparent)',
                    }}
                  >
                    <RiSparklingLine aria-hidden="true" className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--h-nutrition, #E07A2E)' }} />
                    <span>
                      Your resting HR ({Math.round(rhr.value)} bpm) can rise slightly alongside elevated Hb/PCV when fluid intake is low.
                    </span>
                  </div>
                )}

                <p className="text-caption-2-regular leading-relaxed text-text-secondary">
                  {selected.whatItMeasures}
                </p>

                <div className="rounded-2xl bg-background-secondary-default/65 px-3.5 py-2.5">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                    Questions to ask your doctor
                  </span>
                  <ul className="space-y-1 text-[11.5px] text-text-primary">
                    {selected.doctorQuestions.map((q) => (
                      <li key={q}>• {q}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
