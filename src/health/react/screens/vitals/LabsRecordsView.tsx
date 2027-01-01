/**
 * Labs & Records sub-view inspired by the clean Live Vitals UI/UX rhythm:
 * 1. Clean Hero Card (big tabular 6/7 count + DonutChart completion ring + biomarker health bar)
 * 2. 2x2 Bento Grid of key biomarkers (matching Live's scannable card grid with amber border highlights + RangeSlider)
 * 3. Compact [ Panels | Vault ] switcher with clean collapsible clinical panels (CBC, LFT, VIT, MET, LIP, KFT, THY)
 * 4. Full-width bottom action button to jump straight into the 13-marker CBC report
 */
import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  RiAddLine,
  RiAlarmLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiCalendarCheckLine,
  RiCheckLine,
  RiCloseLine,
  RiErrorWarningLine,
  RiFilePdf2Line,
  RiFileTextLine,
  RiFlaskLine,
  RiLockLine,
  RiShieldCheckLine,
  RiSparklingLine,
  RiTimeLine,
  RiUploadCloud2Line,
} from '@remixicon/react'
import { DonutChart, DonutChartPlot } from '@/components/charts/donut-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { DEMO } from '../../../core/util'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { saveCbcReport } from '../../../data/cbcParser'
import { parseLabPdfFile } from '../../../data/labPdfParser'
import type { AppData } from '../../../data/health'
import { vitals } from '../../../data/vitals'
import { useHealthUi } from '../../HealthUi'
import { CbcReportView } from './CbcReportView'
import { RangeSlider } from './RangeSlider'

export type LabMarkerStatus = 'optimal' | 'borderline' | 'high' | 'low'

export interface LabMarker {
  id: string
  name: string
  value: number
  unit: string
  lo: number
  hi: number
  status: LabMarkerStatus
  history?: number[]
}

export interface LabPanel {
  id: string
  code: string
  name: string
  status: 'completed' | 'left' | 'scheduled'
  date?: string
  dueLabel?: string
  markers: LabMarker[]
}

export interface VaultRecord {
  id: string
  month: string
  date: string
  title: string
  lab: string
  kind: 'Blood PDF' | 'CT / Imaging' | 'Prescription'
  summary: string[]
  markerCount?: number
}

const PANELS_KEY = 'h2ai.vitals.labPanels.v3'
const VAULT_KEY = 'h2ai.vitals.vault.v1'
const REMIND_KEY = 'h2ai.vitals.retestRemind.v1'

export function parseLabDate(raw?: string): Date | null {
  if (!raw) return null
  const d = new Date(raw.replace(/\//g, ' '))
  return Number.isNaN(d.getTime()) ? null : d
}

function fmtDisplayDate(raw?: string): string {
  if (!raw) return ''
  return raw.replace(/\//g, ' ')
}

/** 3-tier clinical severity so mild elevations stay Amber consistently across every screen. */
export function markerSeverity(m: LabMarker): 'optimal' | 'borderline' | 'critical' {
  if (m.status === 'optimal') return 'optimal'
  const span = Math.max(0.1, m.hi - m.lo)
  const dev = m.value > m.hi ? m.value - m.hi : m.value < m.lo ? m.lo - m.value : 0
  return dev / span > 0.8 ? 'critical' : 'borderline'
}

const SEV_COLOR = {
  optimal: '#10B981',
  borderline: '#F59E0B',
  critical: '#F43F5E',
} as const

const monthYearFmt = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' })

function computeNextRetest(dates: (string | undefined)[]): string {
  const valid = dates.map(parseLabDate).filter((d): d is Date => d !== null)
  if (!valid.length) return monthYearFmt.format(new Date(Date.now() + 90 * 86_400_000))
  const newest = valid.reduce((a, b) => (a.getTime() >= b.getTime() ? a : b))
  const next = new Date(newest)
  next.setMonth(next.getMonth() + 3)
  return monthYearFmt.format(next)
}

export const DEFAULT_PANELS: LabPanel[] = [
  {
    id: 'cbc',
    code: 'CBC',
    name: 'Complete Blood Count',
    status: 'completed',
    date: '21/Dec/2026',
    markers: [
      { id: 'hb', name: 'Hemoglobin', value: 18.9, unit: 'g/dL', lo: 13.0, hi: 18.0, status: 'high', history: [16.8, 17.9, 18.9] },
      { id: 'pcv', name: 'Hematocrit (PCV)', value: 55.1, unit: '%', lo: 39, hi: 54, status: 'high', history: [49.4, 52.8, 55.1] },
      { id: 'rbc', name: 'RBC Count', value: 5.99, unit: 'M/µL', lo: 4.6, hi: 7.0, status: 'optimal' },
      { id: 'wbc', name: 'Total WBC Count', value: 8800, unit: 'cells/µL', lo: 4000, hi: 11000, status: 'optimal' },
      { id: 'plt', name: 'Platelet Count', value: 2.37, unit: 'Lakhs/µL', lo: 1.5, hi: 5.0, status: 'optimal' },
    ],
  },
  {
    id: 'lft',
    code: 'LFT',
    name: 'Liver Function Test',
    status: 'completed',
    date: '14 Nov 2026',
    markers: [
      { id: 'alt', name: 'SGPT / ALT', value: 54, unit: 'U/L', lo: 7, hi: 45, status: 'borderline', history: [41, 46, 54] },
      { id: 'ast', name: 'SGOT / AST', value: 31, unit: 'U/L', lo: 8, hi: 40, status: 'optimal', history: [28, 30, 31] },
      { id: 'bili', name: 'Bilirubin (Total)', value: 0.8, unit: 'mg/dL', lo: 0.2, hi: 1.2, status: 'optimal', history: [0.9, 0.7, 0.8] },
      { id: 'alp', name: 'ALP', value: 78, unit: 'U/L', lo: 44, hi: 129, status: 'optimal' },
      { id: 'alb', name: 'Albumin', value: 4.4, unit: 'g/dL', lo: 3.5, hi: 5.0, status: 'optimal' },
    ],
  },
  {
    id: 'vitamins',
    code: 'VIT',
    name: 'Iron Studies & Vitamins',
    status: 'completed',
    date: '25 Oct 2026',
    markers: [
      { id: 'iron', name: 'Serum Iron', value: 188, unit: 'µg/dL', lo: 65, hi: 175, status: 'high' },
      { id: 'tsat', name: 'Transferrin Sat.', value: 58.93, unit: '%', lo: 16, hi: 45, status: 'high' },
      { id: 'tibc', name: 'TIBC', value: 319, unit: 'µg/dL', lo: 228, hi: 428, status: 'optimal' },
      { id: 'uibc', name: 'UIBC', value: 131, unit: 'µg/dL', lo: 69, hi: 240, status: 'optimal' },
      { id: 'b12', name: 'Vitamin B12', value: 186, unit: 'pg/mL', lo: 187, hi: 883, status: 'low' },
      { id: 'vitd', name: 'Vitamin D (25-OH)', value: 34.75, unit: 'ng/mL', lo: 30, hi: 100, status: 'optimal' },
      { id: 'ferritin', name: 'Ferritin', value: 24, unit: 'ng/mL', lo: 30, hi: 300, status: 'low', history: [38, 29, 24] },
    ],
  },
  {
    id: 'metabolic',
    code: 'MET',
    name: 'Metabolic & Glucose',
    status: 'completed',
    date: '25 Oct 2026',
    markers: [
      { id: 'hba1c', name: 'HbA1c', value: 4.9, unit: '%', lo: 4.0, hi: 5.6, status: 'optimal', history: [5.5, 5.4, 4.9] },
      { id: 'eag', name: 'Estimated Avg Glucose', value: 93.93, unit: 'mg/dL', lo: 68, hi: 117, status: 'optimal' },
      { id: 'fbg', name: 'Fasting Glucose', value: 92, unit: 'mg/dL', lo: 70, hi: 100, status: 'optimal' },
    ],
  },
  {
    id: 'lipid',
    code: 'LIP',
    name: 'Lipid Profile',
    status: 'completed',
    date: '25 Oct 2026',
    markers: [
      { id: 'chol', name: 'Total Cholesterol', value: 188, unit: 'mg/dL', lo: 120, hi: 200, status: 'optimal' },
      { id: 'tg', name: 'Triglycerides', value: 85, unit: 'mg/dL', lo: 40, hi: 150, status: 'optimal' },
      { id: 'hdl', name: 'HDL Cholesterol', value: 39, unit: 'mg/dL', lo: 40, hi: 90, status: 'low' },
      { id: 'non_hdl', name: 'Non-HDL Cholesterol', value: 149, unit: 'mg/dL', lo: 50, hi: 130, status: 'high' },
      { id: 'ldl', name: 'LDL Cholesterol', value: 132, unit: 'mg/dL', lo: 50, hi: 100, status: 'high' },
      { id: 'vldl', name: 'VLDL Cholesterol', value: 17, unit: 'mg/dL', lo: 5, hi: 30, status: 'optimal' },
      { id: 'chol_hdl', name: 'Chol / HDL Ratio', value: 4.82, unit: 'Ratio', lo: 0, hi: 5.0, status: 'optimal' },
      { id: 'hdl_ldl', name: 'HDL / LDL Ratio', value: 0.3, unit: 'Ratio', lo: 0.5, hi: 3.0, status: 'low' },
      { id: 'ldl_hdl', name: 'LDL / HDL Ratio', value: 3.38, unit: 'Ratio', lo: 0, hi: 3.0, status: 'high' },
    ],
  },
  {
    id: 'kft',
    code: 'KFT',
    name: 'Kidney Function Test',
    status: 'completed',
    date: '18 Aug 2026',
    markers: [
      { id: 'creat', name: 'Creatinine', value: 0.9, unit: 'mg/dL', lo: 0.6, hi: 1.2, status: 'optimal' },
      { id: 'egfr', name: 'eGFR', value: 104, unit: 'mL/min', lo: 90, hi: 130, status: 'optimal' },
    ],
  },
  {
    id: 'thyroid',
    code: 'THY',
    name: 'Thyroid Profile (TSH)',
    status: 'completed',
    date: '25 Oct 2026',
    markers: [
      { id: 'tsh', name: 'TSH (Ultrasensitive)', value: 1.68, unit: 'mIU/L', lo: 0.35, hi: 4.94, status: 'optimal' },
    ],
  },
]

const VAULT_RECORDS: VaultRecord[] = [
  {
    id: 'v0',
    month: 'Dec 2026',
    date: '21/Dec/2026',
    title: 'Complete Blood Count (CBC)',
    lab: 'Wellcheck Diagnostics · 13 lines',
    kind: 'Blood PDF',
    markerCount: 13,
    summary: [
      'Hemoglobin (18.9 g/dL) and PCV (55.1%) slightly above male limit.',
      'WBC (8,800) and Platelets (2.37 Lakhs/µL) optimal.',
    ],
  },
  {
    id: 'v1',
    month: 'Nov 2026',
    date: '14 Nov 2026',
    title: 'Comprehensive Blood Panel + LFT & Vitamins',
    lab: 'Thyrocare · Fasting',
    kind: 'Blood PDF',
    markerCount: 10,
    summary: [
      'SGPT/ALT slightly elevated (54 U/L); recheck after 8 weeks.',
      'Ferritin sits below range (24 ng/mL); consider iron-rich meals.',
    ],
  },
  {
    id: 'v2',
    month: 'Aug 2026',
    date: '18 Aug 2026',
    title: 'Lipid Profile & Kidney Function (KFT)',
    lab: 'Apollo Diagnostics',
    kind: 'Blood PDF',
    markerCount: 6,
    summary: ['Kidney filtration (eGFR 104) is optimal.', 'LDL mildly borderline at 108 mg/dL.'],
  },
  {
    id: 'v3',
    month: 'May 2026',
    date: '09 May 2026',
    title: 'Chest X-Ray & Annual Physician Note',
    lab: 'City Health Imaging',
    kind: 'CT / Imaging',
    summary: [
      'Lungs clear bilaterally; no focal consolidation or effusion.',
      'Cardiomediastinal silhouette within normal limits.',
    ],
  },
]

const EMPTY_PANELS: LabPanel[] = [
  { id: 'cbc', code: 'CBC', name: 'Complete Blood Count', status: 'left', dueLabel: 'Upload PDF to track', markers: [] },
  { id: 'lft', code: 'LFT', name: 'Liver Function Test', status: 'left', dueLabel: 'Upload PDF to track', markers: [] },
  { id: 'vitamins', code: 'VIT', name: 'Iron Studies & Vitamins', status: 'left', dueLabel: 'Upload PDF to track', markers: [] },
  { id: 'metabolic', code: 'MET', name: 'Metabolic & Glucose', status: 'left', dueLabel: 'Upload PDF to track', markers: [] },
  { id: 'lipid', code: 'LIP', name: 'Lipid Profile', status: 'left', dueLabel: 'Upload PDF to track', markers: [] },
  { id: 'kft', code: 'KFT', name: 'Kidney Function Test', status: 'left', dueLabel: 'Upload PDF to track', markers: [] },
  { id: 'thyroid', code: 'THY', name: 'Thyroid Profile (TSH)', status: 'left', dueLabel: 'Upload PDF to track', markers: [] },
]

function loadPanels(): LabPanel[] {
  if (DEMO) return DEFAULT_PANELS
  try {
    const raw = localStorage.getItem(PANELS_KEY)
    if (!raw) return EMPTY_PANELS
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length ? (parsed as LabPanel[]) : EMPTY_PANELS
  } catch {
    return EMPTY_PANELS
  }
}

function loadVault(): VaultRecord[] {
  if (DEMO) return VAULT_RECORDS
  try {
    const raw = localStorage.getItem(VAULT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as VaultRecord[]) : []
  } catch {
    return []
  }
}

function saveVault(next: VaultRecord[]) {
  try {
    localStorage.setItem(VAULT_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
}

function savePanels(next: LabPanel[]) {
  try {
    localStorage.setItem(PANELS_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
}

type SubMode = 'panel' | 'vault'

export function LabsRecordsView({
  data,
  addOpen,
  onAddClose,
}: {
  data: AppData | null
  addOpen: boolean
  onAddClose: () => void
}) {
  const { setTab } = useHealthUi()
  const reduce = useReducedMotion() ?? false
  const [panels, setPanels] = useState<LabPanel[]>(loadPanels)
  const [vault, setVault] = useState<VaultRecord[]>(loadVault)
  const [mode, setMode] = useState<SubMode>('panel')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [cbcOpen, setCbcOpen] = useState(false)
  const [remindOn, setRemindOn] = useState(() => {
    try {
      return localStorage.getItem(REMIND_KEY) !== '0'
    } catch {
      return true
    }
  })

  const [manualName, setManualName] = useState('')
  const [manualVal, setManualVal] = useState('')
  const [manualUnit, setManualUnit] = useState('mg/dL')
  const [addMode, setAddMode] = useState<'menu' | 'manual' | 'plan'>('menu')
  const pdfInputRef = useRef<HTMLInputElement>(null)
  const [parsingPdf, setParsingPdf] = useState(false)

  const handleCbcPdf = async (file: File | undefined) => {
    if (!file) return
    setParsingPdf(true)
    try {
      const bundle = await parseLabPdfFile(file)
      const totalExtracted = bundle.markers.length + (bundle.cbcReport?.markerCount ?? 0)
      if (totalExtracted === 0) {
        toast('No recognizable lab values found in that PDF.')
        return
      }

      if (bundle.cbcReport) saveCbcReport(bundle.cbcReport)

      // Route every parsed marker into its matching panel card (adding missing ones automatically!)
      const updated = panels.map((p) => {
        if (p.id === 'cbc' && bundle.cbcReport) {
          const nextMarkers = p.markers.map((m) => {
            const parsed = bundle.cbcReport!.markers[m.id as keyof typeof bundle.cbcReport.markers]
            if (!parsed) return m
            const lo = parsed.lo ?? m.lo
            const hi = parsed.hi ?? m.hi
            const status: LabMarkerStatus = parsed.value > hi ? 'high' : parsed.value < lo ? 'low' : 'optimal'
            return { ...m, value: parsed.value, lo, hi, status }
          })
          return { ...p, status: 'completed' as const, date: bundle.reportDate ?? 'Today', markers: nextMarkers }
        }
        const forPanel = bundle.markers.filter((m) => m.panelId === p.id)
        if (!forPanel.length) return p
        const byId = new Map(p.markers.map((m) => [m.id, m]))
        for (const m of forPanel) {
          const status: LabMarkerStatus = m.flagged ?? 'optimal'
          const prev = byId.get(m.id)
          byId.set(m.id, {
            id: m.id,
            name: m.name,
            value: m.value,
            unit: m.unit,
            lo: m.lo,
            hi: m.hi,
            status,
            history: prev?.history ? [...prev.history.slice(-2), m.value] : undefined,
          })
        }
        return { ...p, status: 'completed' as const, date: bundle.reportDate ?? 'Today', markers: [...byId.values()] }
      })

      setPanels(updated)
      savePanels(updated)

      // Persist uploaded PDF as a real entry in the Vault timeline with auto-generated findings
      const reportDate = bundle.reportDate ?? new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '/')
      const monthDt = parseLabDate(reportDate)
      const monthLabel = monthDt ? monthYearFmt.format(monthDt) : monthYearFmt.format(new Date())
      const flaggedLines = bundle.markers
        .filter((m) => m.flagged)
        .slice(0, 3)
        .map((m) => `${m.name}: ${m.value} ${m.unit} (${m.flagged === 'high' ? 'High' : 'Low'})`)
      const findings = flaggedLines.length
        ? flaggedLines
        : [`${totalExtracted} markers extracted across ${bundle.panelsDetected.join(', ').toUpperCase()}.`]
      const newRecord: VaultRecord = {
        id: bundle.id,
        month: monthLabel,
        date: reportDate,
        title: `${bundle.panelsDetected.map((id) => id.toUpperCase()).join(' + ')} · ${bundle.fileName}`,
        lab: bundle.labName ?? 'Uploaded PDF',
        kind: 'Blood PDF',
        markerCount: totalExtracted,
        summary: findings,
      }
      const nextVault = [newRecord, ...vault]
      setVault(nextVault)
      saveVault(nextVault)

      haptics.success()
      toast(`Extracted ${totalExtracted} markers across ${bundle.panelsDetected.length} panel${bundle.panelsDetected.length === 1 ? '' : 's'}`)
      onAddClose()
      if (bundle.cbcReport && bundle.markers.length === 0) setCbcOpen(true)
    } catch (e) {
      toast(`Could not parse PDF: ${e instanceof Error ? e.message : 'unknown error'}`)
    } finally {
      setParsingPdf(false)
      if (pdfInputRef.current) pdfInputRef.current.value = ''
    }
  }

  const completed = panels.filter((p) => p.status === 'completed')
  const left = panels.filter((p) => p.status !== 'completed')
  const pct = panels.length ? Math.round((completed.length / panels.length) * 100) : 0
  const nextDueText = left.length ? `${left.map((p) => p.code).join(', ')} due` : 'All done'
  const nextRetestLabel = useMemo(() => computeNextRetest(completed.map((p) => p.date)), [completed])

  const markerCounts = useMemo(() => {
    let optimal = 0
    let borderline = 0
    let out = 0
    for (const p of completed) {
      for (const m of p.markers) {
        if (m.status === 'optimal') optimal++
        else if (m.status === 'borderline') borderline++
        else out++
      }
    }
    return { optimal, borderline, out, total: Math.max(1, optimal + borderline + out) }
  }, [completed])

  // Key 2x2+2 spotlight bento grid (Live-style scannable cards!)
  const spotlightMarkers = useMemo(() => {
    const order = ['hb', 'pcv', 'alt', 'ferritin', 'hba1c', 'ldl']
    const items: { panelId: string; code: string; marker: LabMarker }[] = []
    for (const id of order) {
      for (const p of completed) {
        const found = p.markers.find((m) => m.id === id)
        if (found) items.push({ panelId: p.id, code: p.code, marker: found })
      }
    }
    return items
  }, [completed])

  const rhr = useMemo(() => (data ? vitals(data).find((v) => v.id === 'resting') : undefined), [data])
  const ferritin = completed.flatMap((p) => p.markers).find((m) => m.id === 'ferritin')

  const toggleRemind = () => {
    const next = !remindOn
    setRemindOn(next)
    try {
      localStorage.setItem(REMIND_KEY, next ? '1' : '0')
    } catch {
      /* ignore */
    }
    haptics.select()
    toast(next ? `Retest reminder enabled for ${nextRetestLabel}` : 'Retest reminder paused')
  }

  const markScheduled = (id: string) => {
    const next = panels.map((p) => (p.id === id ? { ...p, status: 'scheduled' as const, dueLabel: 'Scheduled · Next wk' } : p))
    setPanels(next)
    savePanels(next)
    haptics.success()
    toast('Panel marked as scheduled')
  }

  const togglePlanTest = (id: string) => {
    const next = panels.map((p) => {
      if (p.id !== id) return p
      return p.status === 'left'
        ? { ...p, status: 'scheduled' as const, dueLabel: 'Planned for next draw' }
        : p.status === 'scheduled'
          ? { ...p, status: 'left' as const, dueLabel: 'Due soon' }
          : p
    })
    setPanels(next)
    savePanels(next)
    haptics.tap()
  }

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault()
    const num = Number(manualVal)
    if (!manualName.trim() || !Number.isFinite(num)) return
    const next = panels.map((p) =>
      p.id === 'metabolic'
        ? {
            ...p,
            status: 'completed' as const,
            date: 'Today',
            markers: [
              { id: `m-${Date.now()}`, name: manualName.trim(), value: num, unit: manualUnit.trim() || 'u', lo: Math.max(0, num * 0.7), hi: num * 1.25, status: 'optimal' as const },
              ...p.markers,
            ],
          }
        : p,
    )
    setPanels(next)
    savePanels(next)
    setManualName('')
    setManualVal('')
    setAddMode('menu')
    onAddClose()
    haptics.success()
    toast('Marker logged')
  }

  const ringSegments = [
    { id: 'done', name: 'Done', value: completed.length, color: 'var(--health-recovery, #2E947F)' },
    { id: 'left', name: 'Left', value: Math.max(0, left.length), color: 'var(--background-secondary-default, rgba(148,163,184,0.22))' },
  ]

  const vaultGroups = useMemo(() => {
    const map = new Map<string, VaultRecord[]>()
    for (const r of vault) {
      const list = map.get(r.month) ?? []
      list.push(r)
      map.set(r.month, list)
    }
    return [...map.entries()]
  }, [vault])

  return (
    <div className="flex flex-col gap-3.5">
      {/* 1. Hero Card — matches Live Heart Rate hero proportions */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardContent className="flex flex-col gap-3 px-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">
              Lab overview
            </span>
            <button
              type="button"
              onClick={toggleRemind}
              className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-text-secondary transition active:scale-95"
              style={remindOn ? { color: 'var(--health-recovery, #2E947F)' } : undefined}
            >
              <RiAlarmLine aria-hidden="true" className="size-3.5" />
              {remindOn ? `${nextRetestLabel} alert on` : 'Set reminder'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col">
              <div className="flex items-baseline gap-1.5">
                <span className="tabular-nums text-[36px] font-bold leading-none text-text-primary">
                  {completed.length}/{panels.length}
                </span>
                <span className="text-caption-1-medium text-text-secondary">panels</span>
              </div>
              <span className="mt-1.5 text-caption-2-medium text-text-secondary">
                {markerCounts.optimal} optimal · {markerCounts.borderline + markerCounts.out} flagged · {nextDueText}
              </span>
              {/* Slim stacked biomarker bar */}
              <div className="mt-2.5 flex h-2 w-44 max-w-full overflow-hidden rounded-full bg-background-secondary-default">
                <div
                  className="h-full"
                  style={{ width: `${(markerCounts.optimal / markerCounts.total) * 100}%`, backgroundColor: 'var(--health-recovery, #2E947F)' }}
                />
                <div
                  className="h-full"
                  style={{ width: `${(markerCounts.borderline / markerCounts.total) * 100}%`, backgroundColor: 'var(--h-nutrition, #E07A2E)' }}
                />
                <div
                  className="h-full"
                  style={{ width: `${(markerCounts.out / markerCounts.total) * 100}%`, backgroundColor: 'var(--danger, #EF4444)' }}
                />
              </div>
            </div>

            <div className="relative size-20 shrink-0">
              <DonutChart segments={ringSegments}>
                <DonutChartPlot>
                  <div className="flex flex-col items-center leading-none">
                    <span className="tabular-nums text-body-2-semibold font-bold text-text-primary">{pct}%</span>
                    <span className="mt-0.5 text-[8.5px] font-bold uppercase tracking-wider text-text-secondary">Tracked</span>
                  </div>
                </DonutChartPlot>
              </DonutChart>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. 2x2 Bento Grid of Key Biomarkers (Live Vitals rhythm — crisp & scannable!) */}
      <section aria-label="Key lab biomarkers" className="grid grid-cols-2 gap-3">
        {spotlightMarkers.map(({ panelId, code, marker }) => {
          const sev = markerSeverity(marker)
          const isOptimal = sev === 'optimal'
          const tone = sev === 'optimal' ? 'good' : sev === 'critical' ? 'bad' : 'warn'
          const accent = SEV_COLOR[sev]
          const badgeText = isOptimal
            ? `within ${marker.lo}–${marker.hi}`
            : marker.status === 'low'
              ? `below ${marker.lo}–${marker.hi}`
              : `above ${marker.lo}–${marker.hi}`
          const hist = marker.history
          const prevDelta = hist && hist.length >= 2 ? hist[hist.length - 1] - hist[hist.length - 2] : null

          return (
            <Card
              key={`${panelId}-${marker.id}`}
              className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5 transition active:scale-[0.99]"
              style={
                !isOptimal
                  ? { borderColor: `color-mix(in srgb, ${accent} 50%, transparent)` }
                  : undefined
              }
            >
              <CardContent className="px-3.5">
                <button
                  type="button"
                  onClick={() => {
                    haptics.select()
                    if (panelId === 'cbc') setCbcOpen(true)
                    else {
                      setMode('panel')
                      setExpanded((prev) => ({ ...prev, [panelId]: true }))
                    }
                  }}
                  className="flex w-full flex-col items-start text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="truncate text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">
                      {marker.name}
                    </span>
                    <span className="text-[9.5px] font-bold text-text-secondary">{code}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
                    <span className="tabular-nums text-[28px] font-bold leading-none text-text-primary">
                      {marker.value}
                    </span>
                    <span className="text-[12px] font-medium text-text-secondary">{marker.unit}</span>
                    {prevDelta !== null && prevDelta !== 0 && (
                      <span className="tabular-nums ml-0.5 text-[10.5px] font-semibold text-text-secondary">
                        {prevDelta > 0 ? '↑' : '↓'}{Math.abs(Math.round(prevDelta * 10) / 10)}
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 w-full">
                    <RangeSlider value={marker.value} lo={marker.lo} hi={marker.hi} tone={tone} />
                  </div>
                  <Badge
                    variant="secondary"
                    className="mt-2.5 gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
                    style={{
                      color: accent,
                      backgroundColor: `color-mix(in srgb, ${accent} 15%, transparent)`,
                    }}
                  >
                    {isOptimal ? <RiCheckLine aria-hidden="true" className="size-3" /> : <RiErrorWarningLine aria-hidden="true" className="size-3" />}
                    <span className="truncate">{badgeText}</span>
                  </Badge>
                </button>
              </CardContent>
            </Card>
          )
        })}
      </section>

      {/* Actionable Wearable + Lab Cross-Link */}
      {ferritin && rhr && (
        <button
          type="button"
          onClick={() => {
            haptics.select()
            setTab('ai')
          }}
          className="flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-start transition active:scale-[0.99]"
          style={{
            borderColor: 'color-mix(in srgb, #F59E0B 30%, transparent)',
            backgroundColor: 'color-mix(in srgb, #F59E0B 7%, transparent)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <RiSparklingLine aria-hidden="true" className="size-4 shrink-0" style={{ color: '#F59E0B' }} />
            <p className="text-[11.5px] leading-snug text-text-primary">
              Low Ferritin ({ferritin.value} {ferritin.unit}) may affect resting HR ({Math.round(rhr.value)} bpm
              {rhr.range ? ` vs ${Math.round(rhr.range.lo)}–${Math.round(rhr.range.hi)} baseline` : ''}).
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[10.5px] font-bold" style={{ color: '#F59E0B' }}>
            Ask
            <RiArrowRightSLine aria-hidden="true" className="size-3.5" />
          </span>
        </button>
      )}

      {/* 3. Segmented Switcher: Panels (N) | PDF Vault (N) */}
      <div
        role="tablist"
        aria-label="Labs view mode"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-line/70 bg-surface/85 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'panel'}
          onClick={() => {
            haptics.select()
            setMode('panel')
          }}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-3 text-[11.5px] font-bold transition ${
            mode === 'panel'
              ? 'border border-line bg-ink/12 text-text-primary shadow-sm'
              : 'text-text-secondary'
          }`}
        >
          <RiFlaskLine aria-hidden="true" className="size-3.5" />
          Panels ({panels.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'vault'}
          onClick={() => {
            haptics.select()
            setMode('vault')
          }}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-3 text-[11.5px] font-bold transition ${
            mode === 'vault'
              ? 'border border-line bg-ink/12 text-text-primary shadow-sm'
              : 'text-text-secondary'
          }`}
        >
          <RiFileTextLine aria-hidden="true" className="size-3.5" />
          PDF Vault ({vault.length})
        </button>
      </div>

      {mode === 'panel' ? (
        <div className="flex flex-col gap-2">
          {panels.map((p) => {
            if (p.status !== 'completed') {
              return (
                <Card key={p.id} className="gap-0 rounded-2xl border border-dashed border-line bg-surface/35 py-3">
                  <CardContent className="flex items-center justify-between gap-2 px-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-background-secondary-default text-[10px] font-bold text-text-secondary">
                        {p.code}
                      </span>
                      <div className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate text-body-2-semibold font-bold text-text-primary">{p.name}</span>
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-text-secondary">
                          <RiTimeLine aria-hidden="true" className="size-3" />
                          {p.dueLabel ?? 'Due soon'}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => toast('PDF upload parser ready on device')}
                        className="h-8 rounded-xl border border-line px-2.5 text-[11px]"
                      >
                        <RiUploadCloud2Line data-icon="inline-start" aria-hidden="true" />
                        Upload
                      </Button>
                      {p.status === 'left' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Mark scheduled"
                          onClick={() => markScheduled(p.id)}
                          className="size-8 rounded-xl border border-line text-text-secondary"
                        >
                          <RiCalendarCheckLine aria-hidden="true" className="size-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            }

            const issueCount = p.markers.filter((m) => m.status !== 'optimal').length
            const hasCritical = p.markers.some((m) => markerSeverity(m) === 'critical')
            const isOpen = !!expanded[p.id]
            const toneColor = hasCritical
              ? SEV_COLOR.critical
              : issueCount > 0
                ? SEV_COLOR.borderline
                : SEV_COLOR.optimal

            return (
              <Card key={p.id} className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3">
                <Collapsible open={isOpen} onOpenChange={(v) => setExpanded((prev) => ({ ...prev, [p.id]: v }))}>
                  <CollapsibleTrigger asChild>
                    <button type="button" className="flex w-full items-center justify-between gap-2.5 px-3.5 py-0.5 text-start outline-none">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex size-9 shrink-0 items-center justify-center rounded-xl text-[10px] font-bold"
                          style={{ color: toneColor, backgroundColor: `color-mix(in srgb, ${toneColor} 14%, transparent)` }}
                        >
                          {p.code}
                        </span>
                        <div className="flex min-w-0 flex-col leading-tight">
                          <span className="truncate text-body-2-semibold font-bold text-text-primary">{p.name}</span>
                          <span className="mt-0.5 text-[11px] text-text-secondary">
                            {fmtDisplayDate(p.date)} · {p.markers.length - issueCount}/{p.markers.length} optimal
                            {p.id === 'cbc' ? ' (key)' : ''}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className="gap-1 px-2 py-0.5 text-[10px] font-bold"
                          style={{ color: toneColor, backgroundColor: `color-mix(in srgb, ${toneColor} 13%, transparent)` }}
                        >
                          {issueCount > 0 ? <RiErrorWarningLine aria-hidden="true" className="size-3" /> : <RiCheckLine aria-hidden="true" className="size-3" />}
                          {issueCount > 0 ? `${issueCount} ${issueCount === 1 ? 'flag' : 'flags'}` : 'Optimal'}
                        </Badge>
                        <RiArrowDownSLine aria-hidden="true" className={`size-4 text-text-secondary transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      </div>
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="mt-3 flex flex-col gap-2.5 border-t border-line/50 px-3.5 pt-3">
                      {p.id === 'cbc' && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                          Key markers ({p.markers.length} of 13 shown)
                        </span>
                      )}
                      {p.markers.map((m) => (
                        <MarkerRow key={m.id} marker={m} />
                      ))}
                      {p.id === 'cbc' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setCbcOpen(true)}
                          className="mt-1 justify-between rounded-xl border border-line px-3 text-xs font-bold"
                        >
                          Open full CBC report (13 markers)
                          <RiArrowRightSLine data-icon="inline-end" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </Card>
            )
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {vaultGroups.map(([month, records]) => (
            <div key={month} className="flex flex-col gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">{month}</span>
              <div className="flex flex-col gap-2.5 border-l-2 border-line pl-3.5">
                {records.map((r) => (
                  <Card key={r.id} className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5">
                    <CardContent className="flex flex-col gap-2 px-4">
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary" className="text-[10px] font-bold">{fmtDisplayDate(r.date)}</Badge>
                          <Badge variant="secondary" className="text-[10px] font-semibold">{r.kind}</Badge>
                        </div>
                        <span className="text-body-2-semibold font-bold text-text-primary">{r.title}</span>
                        <span className="text-[11px] text-text-secondary">
                          {r.lab}{r.markerCount ? ` · ${r.markerCount} markers` : ''}
                        </span>
                      </div>
                      <div className="rounded-xl bg-background-secondary-default/55 px-3 py-2">
                        <span className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                          <RiSparklingLine aria-hidden="true" className="size-3" />
                          Key findings
                        </span>
                        <ul className="space-y-1 text-[11.5px] leading-snug text-text-primary">
                          {r.summary.map((s) => <li key={s}>• {s}</li>)}
                        </ul>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            if (r.id === 'v0') setCbcOpen(true)
                            else {
                              setMode('panel')
                              const targetPanel = r.id === 'v1' ? 'lft' : r.id === 'v2' ? 'lipid' : 'cbc'
                              setExpanded((prev) => ({ ...prev, [targetPanel]: true }))
                            }
                          }}
                          className="h-8 flex-1 justify-center rounded-xl border border-line text-[11px] font-bold"
                        >
                          <RiFlaskLine data-icon="inline-start" aria-hidden="true" />
                          Open structured results
                        </Button>
                        <Button
                          variant="secondary"
                          size="icon"
                          aria-label={`View original PDF for ${r.title}`}
                          onClick={() => toast(`Opening ${r.title} PDF`)}
                          className="size-8 shrink-0 rounded-xl border border-line text-text-secondary"
                        >
                          <RiFilePdf2Line aria-hidden="true" className="size-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {cbcOpen && <CbcReportView data={data} onClose={() => setCbcOpen(false)} />}
      </AnimatePresence>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {addOpen && (
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Add lab or record"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100] flex items-end justify-center bg-black/65 backdrop-blur-[4px]"
                onClick={() => { setAddMode('menu'); onAddClose() }}
              >
                <motion.div
                  initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
                  animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={(e) => e.stopPropagation()}
                  className="health-overview ai-scope w-full max-w-xl rounded-t-[28px] border-t border-line bg-bg px-5 pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink shadow-2xl"
                >
                  <div aria-hidden="true" className="mx-auto mb-3 h-1 w-9 rounded-full bg-ink/25" />
                  <div className="mb-3.5 flex items-center justify-between">
                    <span className="text-body-semibold font-bold text-text-primary">
                      {addMode === 'manual' ? 'Log single marker' : addMode === 'plan' ? 'Plan upcoming lab tests' : 'Add lab or record'}
                    </span>
                    <button
                      type="button"
                      aria-label="Close"
                      onClick={() => { setAddMode('menu'); onAddClose() }}
                      className="flex size-9 items-center justify-center rounded-full bg-background-secondary-default text-text-primary"
                    >
                      <RiCloseLine aria-hidden="true" className="size-5" />
                    </button>
                  </div>
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    onChange={(e) => void handleCbcPdf(e.currentTarget.files?.[0])}
                  />
                  {addMode === 'menu' && (
                    <div className="flex flex-col gap-2.5">
                      <button
                        type="button"
                        disabled={parsingPdf}
                        onClick={() => pdfInputRef.current?.click()}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-start transition active:scale-[0.99] disabled:opacity-60"
                        style={{
                          borderColor: 'color-mix(in srgb, #10B981 35%, transparent)',
                          backgroundColor: 'color-mix(in srgb, #10B981 7%, transparent)',
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                            style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#10B981' }}
                          >
                            <RiShieldCheckLine aria-hidden="true" className="size-5" />
                          </span>
                          <div className="flex min-w-0 flex-col leading-tight">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-body-2-semibold font-bold text-text-primary">
                                {parsingPdf ? 'Extracting markers…' : 'Import Lab PDF'}
                              </span>
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold"
                                style={{ backgroundColor: 'rgba(16, 185, 129, 0.16)', color: '#10B981' }}
                              >
                                <RiLockLine aria-hidden="true" className="size-2.5" />
                                Offline
                              </span>
                            </div>
                            <span className="mt-0.5 text-[11px] text-text-secondary">
                              Processed 100% on-device · Auto-extracts markers, units &amp; ranges
                            </span>
                          </div>
                        </div>
                        <RiArrowRightSLine aria-hidden="true" className="size-4.5 shrink-0 text-text-secondary opacity-70" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setAddMode('manual')}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface/65 p-3.5 text-start transition active:scale-[0.99]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                            style={{ backgroundColor: 'rgba(59, 130, 246, 0.14)', color: '#3B82F6' }}
                          >
                            <RiAddLine aria-hidden="true" className="size-5" />
                          </span>
                          <div className="flex min-w-0 flex-col leading-tight">
                            <span className="truncate text-body-2-semibold font-bold text-text-primary">
                              Log single marker manually
                            </span>
                            <span className="mt-0.5 text-[11px] text-text-secondary">
                              SGPT, HbA1c, TSH, Hemoglobin, Ferritin
                            </span>
                          </div>
                        </div>
                        <RiArrowRightSLine aria-hidden="true" className="size-4.5 shrink-0 text-text-secondary opacity-70" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setAddMode('plan')}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface/65 p-3.5 text-start transition active:scale-[0.99]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                            style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#F59E0B' }}
                          >
                            <RiCalendarCheckLine aria-hidden="true" className="size-5" />
                          </span>
                          <div className="flex min-w-0 flex-col leading-tight">
                            <span className="truncate text-body-2-semibold font-bold text-text-primary">
                              Plan upcoming lab tests
                            </span>
                            <span className="mt-0.5 text-[11px] text-text-secondary">
                              Track doctor-ordered panels &amp; retest reminders
                            </span>
                          </div>
                        </div>
                        <RiArrowRightSLine aria-hidden="true" className="size-4.5 shrink-0 text-text-secondary opacity-70" />
                      </button>
                    </div>
                  )}
                  {addMode === 'manual' && (
                    <form onSubmit={submitManual} className="flex flex-col gap-3">
                      <Input value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="Marker name (e.g. TSH, Ferritin)" required />
                      <div className="grid grid-cols-2 gap-2.5">
                        <Input type="number" step="any" value={manualVal} onChange={(e) => setManualVal(e.target.value)} placeholder="Value" required />
                        <Input value={manualUnit} onChange={(e) => setManualUnit(e.target.value)} placeholder="Unit" />
                      </div>
                      <div className="flex gap-2">
                        <Button type="button" variant="secondary" className="flex-1 rounded-xl" onClick={() => setAddMode('menu')}>Back</Button>
                        <Button type="submit" variant="primary" className="flex-1 rounded-xl">Save marker</Button>
                      </div>
                    </form>
                  )}
                  {addMode === 'plan' && (
                    <div className="flex flex-col gap-2">
                      {panels.filter((p) => p.status !== 'completed').map((p) => (
                        <button key={p.id} type="button" onClick={() => togglePlanTest(p.id)} className="flex items-center justify-between rounded-xl border border-line bg-surface px-3.5 py-2.5 text-start">
                          <span className="text-body-2-semibold font-semibold text-text-primary">{p.name}</span>
                          <Badge variant="secondary" className="text-[10px] font-bold">{p.status === 'scheduled' ? 'Planned ✓' : 'Tap to plan'}</Badge>
                        </button>
                      ))}
                      <Button variant="primary" className="mt-2 rounded-xl" onClick={() => { setAddMode('menu'); onAddClose() }}>Done</Button>
                    </div>
                  )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  )
}

function MarkerRow({ marker }: { marker: LabMarker }) {
  const sev = markerSeverity(marker)
  const tone = sev === 'optimal' ? 'good' : sev === 'critical' ? 'bad' : 'warn'
  const valColor = SEV_COLOR[sev]
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-[12px]">
        <span className="font-semibold text-text-primary">{marker.name}</span>
        <span className="tabular-nums font-bold" style={{ color: valColor }}>
          {marker.value} <span className="text-[10.5px] font-normal text-text-secondary">{marker.unit}</span>
        </span>
      </div>
      <RangeSlider value={marker.value} lo={marker.lo} hi={marker.hi} tone={tone} />
      <div className="flex items-center justify-between text-[10px] text-text-secondary">
        <span className="tabular-nums">Ref: {marker.lo} – {marker.hi}</span>
        {marker.history && marker.history.length > 1 && (
          <span className="tabular-nums">{marker.history.join(' → ')}</span>
        )}
      </div>
    </div>
  )
}
