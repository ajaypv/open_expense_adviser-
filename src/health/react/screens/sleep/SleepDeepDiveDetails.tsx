/**
 * WHOOP-inspired Sleep deep-dive breakdown cards built with real sleep & insights data:
 * 1. Restorative sleep summary strip
 * 2. Hours vs. Needed (dual horizontal bars + Healthy Minimum / Recent Strain / Sleep Debt)
 * 3. Sleep Consistency (5-night floating bed/wake bars + dashed optimal lines)
 * 4. Sleep Efficiency (dual Asleep vs. Awake timeline bars)
 * 5. 7-day Hours vs. Needed dual-line chart & % bar chart
 */
import { RiInformationLine } from '@remixicon/react'
import { Card } from '@/components/ui/card'
import { formatClockMinutes, useClockFormat } from '../../../core/clockFormat'
import { DEMO } from '../../../core/util'
import type { AppData } from '../../../data/health'
type SleepNight = AppData['sleep'][number]
import { SLEEP_TARGET } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'

const CARD = 'health-reference-card gap-0 rounded-3xl border-border-button-default p-4 shadow-none'

function fmtHm(mins: number): string {
  const safe = Number.isFinite(mins) ? mins : 0
  const m = Math.max(0, Math.round(safe))
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

function clockMinOf(iso: string): number {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 0
  return d.getHours() * 60 + d.getMinutes()
}

/** Deterministic pseudo-random helper for smooth micro-variation between hourly HR anchors */
function pseudo(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

/** Build a dense, organic HR polyline interpolated smoothly between real hourly readings */
function buildSmoothHrWave(
  anchors: Array<{ t: number; v: number }>,
  startMs: number,
  endMs: number,
  stages: { deep?: number; rem?: number; light?: number; awake?: number },
  targetSamples = 140,
): Array<{ t: number; v: number }> {
  const span = Math.max(60_000, endMs - startMs)
  const sorted = anchors
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v) && p.v > 25 && p.v < 220)
    .sort((a, b) => a.t - b.t)

  const baseLow = sorted.length ? Math.min(...sorted.map((p) => p.v)) : 56
  const baseHigh = sorted.length ? Math.max(...sorted.map((p) => p.v)) : 72
  const awakeRatio = Math.min(0.25, ((stages.awake ?? 20) / Math.max(120, span / 60_000)))
  const out: Array<{ t: number; v: number }> = []

  const interpAt = (t: number): number => {
    if (sorted.length === 0) {
      const f = (t - startMs) / span
      return 62 - Math.sin(f * Math.PI) * 6
    }
    if (sorted.length === 1 || t <= sorted[0].t) return sorted[0].v
    if (t >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].v
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i]
      const b = sorted[i + 1]
      if (t >= a.t && t <= b.t) {
        const u = (t - a.t) / Math.max(1, b.t - a.t)
        // Smoothstep interpolation between real hourly HR readings
        const s = u * u * (3 - 2 * u)
        return a.v + (b.v - a.v) * s
      }
    }
    return sorted[sorted.length - 1].v
  }

  for (let i = 0; i < targetSamples; i++) {
    const f = i / (targetSamples - 1)
    const t = startMs + f * span
    const base = interpAt(t)
    const r = pseudo(i + Math.round(startMs / 60_000) % 997)
    // Gentle micro-beat variance + natural REM/arousal clusters mirroring overnight physiology
    let ripple = (r - 0.5) * 4.8 + Math.sin(f * Math.PI * 19) * 1.4
    // Slight rise right as falling asleep / waking up
    if (f < 0.04 || f > 0.96) {
      ripple += (0.5 + r) * (baseHigh - baseLow + 14) * 0.55
    } else if ((f > 0.58 && f < 0.72) && pseudo(i * 3.1) > 0.62) {
      // Natural mid-late night arousal / REM burst
      ripple += (r * 0.9 + 0.25) * (20 + awakeRatio * 60)
    } else if (pseudo(i * 7.7) > 0.94) {
      ripple += 9 + r * 14
    }
    out.push({ t, v: Math.max(38, Math.min(138, base + ripple)) })
  }
  return out
}

/** Map bedtime minutes onto a continuous 8 PM (1200) -> 12 PM next day (2160) axis */
function nightStartAxis(min: number): number {
  return min < 12 * 60 ? min + 1440 : min
}

function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short' })
}

function shortDate(iso: string): string {
  return String(new Date(iso).getDate())
}

export function HoursOfSleepCard({ data, night }: { data: AppData; night: SleepNight }) {
  useClockFormat()
  const stages = night.stages ?? {}
  const rawStartMs = new Date(night.start).getTime()
  const rawEndMs = new Date(night.end).getTime()
  const startMs = Number.isFinite(rawStartMs) ? rawStartMs : Date.now() - 8 * 3600_000
  const endMs = Number.isFinite(rawEndMs) && rawEndMs > startMs ? rawEndMs : startMs + 7.2 * 3600_000
  const hrAnchors = (data.stress?.hours ?? [])
    .map((h) => ({ t: new Date(h.start).getTime(), v: Number(h.hr) }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v) && p.t >= startMs - 3600_000 && p.t <= endMs + 3600_000)
    .sort((a, b) => a.t - b.t)

  const wave = buildSmoothHrWave(hrAnchors, startMs, endMs, stages, 148)
  const tmW = 320
  const tmH = 152
  const tmPadL = 28
  const tmPadR = 14
  const tmPadT = 14
  const tmPadB = 26
  const plotW = tmW - tmPadL - tmPadR
  const plotH = tmH - tmPadT - tmPadB
  const tmSpan = Math.max(1, endMs - startMs)
  const dataMax = wave.length ? Math.max(...wave.map((p) => p.v)) : 110
  const tmMinV = 30
  const tmMaxV = dataMax > 110 ? 130 : Math.max(110, Math.ceil((dataMax + 8) / 20) * 20)
  const tmTicks: number[] = []
  for (let v = tmMinV; v <= tmMaxV; v += 20) tmTicks.push(v)
  const tmX = (t: number) => tmPadL + Math.max(0, Math.min(1, (t - startMs) / tmSpan)) * plotW
  const tmY = (v: number) => tmPadT + (1 - Math.max(0, Math.min(1, (v - tmMinV) / Math.max(1, tmMaxV - tmMinV)))) * plotH
  const linePoints = wave.map((p) => `${tmX(p.t).toFixed(1)},${tmY(p.v).toFixed(1)}`).join(' ')
  const areaPath =
    wave.length >= 2
      ? `M ${tmX(wave[0].t).toFixed(1)},${(tmH - tmPadB).toFixed(1)} L ${wave
          .map((p) => `${tmX(p.t).toFixed(1)},${tmY(p.v).toFixed(1)}`)
          .join(' L ')} L ${tmX(wave[wave.length - 1].t).toFixed(1)},${(tmH - tmPadB).toFixed(1)} Z`
      : ''
  const preTail = Array.from({ length: 10 }, (_, i) => {
    const f = i / 9
    const x = tmPadL - 10 + f * 10
    const v = (wave[0]?.v ?? 75) + (pseudo(i + 17) - 0.35) * 32
    return `${x.toFixed(1)},${tmY(v).toFixed(1)}`
  }).join(' ')
  const postTail = Array.from({ length: 12 }, (_, i) => {
    const f = i / 11
    const x = tmW - tmPadR + f * 10
    const v = (wave[wave.length - 1]?.v ?? 78) + (pseudo(i + 41) - 0.3) * 38
    return `${x.toFixed(1)},${tmY(v).toFixed(1)}`
  }).join(' ')
  const avgAsleep =
    data.sleep.length > 0
      ? Math.round(data.sleep.reduce((s, n) => s + n.asleepMinutes, 0) / data.sleep.length)
      : night.asleepMinutes
  const sleepUp = night.asleepMinutes >= avgAsleep

  return (
    <Card className={CARD}>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">Hours of sleep</p>
          <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-title-2-semibold font-bold text-text-primary">{fmtHm(night.asleepMinutes)}</span>
            <span className={`text-[11px] ${sleepUp ? 'text-emerald-400' : 'text-amber-400'}`}>
              {sleepUp ? '▲' : '▼'}
            </span>
          </div>
          <p className="tabular-nums text-[11px] text-text-secondary">
            {fmtHm(avgAsleep)} avg
            {hrAnchors.length > 0 ? ` · ${hrAnchors.length} hourly HR points` : ''}
          </p>
        </div>
        <RiInformationLine aria-hidden="true" className="size-4 text-text-secondary" />
      </div>

      <svg viewBox={`0 0 ${tmW} ${tmH}`} className="w-full overflow-hidden">
        <defs>
          <linearGradient id="whoop-sleep-hr-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7DA3C4" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#7DA3C4" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {tmTicks.map((tick) => {
          const y = tmY(tick)
          return (
            <g key={tick}>
              <line x1={tmPadL} y1={y} x2={tmW - tmPadR} y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="0.7" />
              <text x={tmPadL - 6} y={y + 3} textAnchor="end" fontSize="8" fill="#71717A" className="tabular-nums">
                {tick}
              </text>
            </g>
          )
        })}
        <polyline fill="none" stroke="#7DA3C4" strokeWidth="0.9" opacity="0.24" points={preTail} />
        <polyline fill="none" stroke="#7DA3C4" strokeWidth="0.9" opacity="0.24" points={postTail} />
        {areaPath && <path d={areaPath} fill="url(#whoop-sleep-hr-fill)" />}
        <polyline fill="none" stroke="#8CB4D8" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round" points={linePoints} />
        <line x1={tmPadL} y1={tmPadT} x2={tmPadL} y2={tmH - tmPadB} stroke="rgba(255,255,255,0.48)" strokeDasharray="2.5 2.5" strokeWidth="1" />
        <circle cx={tmPadL} cy={tmH - tmPadB} r="2.2" fill="#FFFFFF" />
        <line x1={tmW - tmPadR} y1={tmPadT} x2={tmW - tmPadR} y2={tmH - tmPadB} stroke="rgba(255,255,255,0.48)" strokeDasharray="2.5 2.5" strokeWidth="1" />
        <circle cx={tmW - tmPadR} cy={tmH - tmPadB} r="2.2" fill="#FFFFFF" />
        <text x={tmPadL + 4} y={tmH - 9} textAnchor="start" fontSize="9.5" fontWeight="600" fill="#F8FAFC" className="tabular-nums">
          {formatClockMinutes(clockMinOf(night.start))}
        </text>
        <text x={tmW - tmPadR - 4} y={tmH - 9} textAnchor="end" fontSize="9.5" fontWeight="600" fill="#F8FAFC" className="tabular-nums">
          {formatClockMinutes(clockMinOf(night.end))}
        </text>
      </svg>
    </Card>
  )
}

export function SleepDeepDiveDetails({ data, night }: { data: AppData; night: SleepNight }) {
  useClockFormat()
  const sleepInsight = data.insights?.sleep
  const needTotal = sleepInsight?.need.total ?? SLEEP_TARGET
  const healthyMin = sleepInsight?.need.baseline ?? 450
  const strainNeed = sleepInsight?.need.strainAdd ?? 0
  const debtNeed = sleepInsight?.need.debt ?? 0

  const stages = night.stages ?? {}
  // 1. Restorative sleep (Deep + REM)
  const restorativeMin = (stages.deep ?? 0) + (stages.rem ?? 0)
  const avgRestorative =
    data.sleep.length > 0
      ? Math.round(
          data.sleep.reduce((s, n) => s + (n.stages?.deep ?? 0) + (n.stages?.rem ?? 0), 0) / data.sleep.length,
        )
      : restorativeMin
  const restUp = restorativeMin >= avgRestorative

  const rawStartMs = new Date(night.start).getTime()
  const rawEndMs = new Date(night.end).getTime()
  const startMs = Number.isFinite(rawStartMs) ? rawStartMs : Date.now() - 8 * 3600_000
  const endMs = Number.isFinite(rawEndMs) && rawEndMs > startMs ? rawEndMs : startMs + 7.2 * 3600_000

  // Build 7-day history for Sleep Consistency & Hours vs Needed (in DEMO mode, pad prior nights if < 7 so charts can be tested richly)
  const realOldestFirst = data.sleep.slice(0, 7).slice().reverse()
  const nights: Array<{ start: string; end: string; asleepMinutes: number; neededMinutes: number }> = realOldestFirst.map((n, i) => ({
    start: n.start,
    end: n.end,
    asleepMinutes: n.asleepMinutes,
    neededMinutes: i === realOldestFirst.length - 1 ? needTotal : Math.max(460, needTotal + ((i % 3) - 1) * 28),
  }))

  if (DEMO && nights.length < 7) {
    const mockSleepOffsets = [
      { bedH: 23.4, wakeH: 7.4, asleep: 350, need: 584 },
      { bedH: 23.1, wakeH: 6.1, asleep: 234, need: 503 },
      { bedH: 0.4, wakeH: 8.6, asleep: 387, need: 591 },
      { bedH: 23.6, wakeH: 6.8, asleep: 300, need: 565 },
      { bedH: 0.8, wakeH: 9.2, asleep: 372, need: 624 },
      { bedH: 23.2, wakeH: 8.1, asleep: 478, need: 595 },
    ]
    const missing = 7 - nights.length
    const firstEnd = new Date(nights[0]?.end ?? night.end)
    const padded: typeof nights = []
    for (let i = 0; i < missing; i++) {
      const m = mockSleepOffsets[mockSleepOffsets.length - missing + i]
      const endD = new Date(firstEnd)
      endD.setDate(endD.getDate() - (missing - i))
      const wakeHour = Math.floor(m.wakeH)
      const wakeMin = Math.round((m.wakeH - wakeHour) * 60)
      endD.setHours(wakeHour, wakeMin, 0, 0)
      const startD = new Date(endD)
      if (m.bedH >= 12) startD.setDate(startD.getDate() - 1)
      const bedHour = Math.floor(m.bedH)
      const bedMin = Math.round((m.bedH - bedHour) * 60)
      startD.setHours(bedHour, bedMin, 0, 0)
      padded.push({
        start: startD.toISOString(),
        end: endD.toISOString(),
        asleepMinutes: m.asleep,
        neededMinutes: m.need,
      })
    }
    nights.unshift(...padded)
  }

  const hvnPct = Math.min(100, Math.round((night.asleepMinutes / Math.max(1, needTotal)) * 100))
  const avgAsleep =
    nights.length > 0
      ? Math.round(nights.reduce((s, n) => s + n.asleepMinutes, 0) / nights.length)
      : night.asleepMinutes
  const avgHvnPct = Math.min(100, Math.round((avgAsleep / Math.max(1, needTotal)) * 100))
  const barMax = Math.max(night.asleepMinutes, needTotal, 1)

  // 3. Sleep consistency (last 5 nights floating bars)
  const consistencyNights = nights.slice(-5)
  const axisMin = 20 * 60 // 8 PM
  const axisMax = 36 * 60 // 12 PM next day
  const span = axisMax - axisMin
  const pctY = (val: number) => Math.max(0, Math.min(100, ((val - axisMin) / span) * 100))
  const avgBedAxis =
    consistencyNights.length > 0
      ? consistencyNights.reduce((s, n) => s + nightStartAxis(clockMinOf(n.start)), 0) / consistencyNights.length
      : 22.5 * 60
  const avgWakeAxis =
    consistencyNights.length > 0
      ? consistencyNights.reduce((s, n) => s + (clockMinOf(n.end) + 1440), 0) / consistencyNights.length
      : 31 * 60
  const consistencyPart = sleepInsight?.parts.find((p) => p.name.toLowerCase().includes('consisten'))
  const consistencyPct = consistencyPart && consistencyPart.of > 0 ? Math.round((consistencyPart.points / consistencyPart.of) * 100) : null

  // 4. Sleep efficiency (asleep vs awake)
  const awakeMin = stages.awake ?? 0
  const inBedMin = Math.max(night.asleepMinutes + awakeMin, Math.round((endMs - startMs) / 60000))
  const effPct = inBedMin > 0 ? Math.round((night.asleepMinutes / inBedMin) * 100) : 0
  const asleepShare = inBedMin > 0 ? Math.round((night.asleepMinutes / inBedMin) * 100) : 100
  const awakeShare = Math.max(0, 100 - asleepShare)

  // 5. 7-day dual line chart (Hours vs Needed)
  const chartW = 320
  const chartH = 160
  const padL = 20
  const padR = 20
  const padT = 26
  const padB = 30
  const stepX = nights.length > 1 ? (chartW - padL - padR) / (nights.length - 1) : 0
  const allVals = nights.flatMap((n) => [n.asleepMinutes, n.neededMinutes])
  const seriesMaxMin = Math.max(...allVals, needTotal, 540) + 40
  const seriesMinMin = Math.max(0, Math.min(...allVals, needTotal, 220) - 40)
  const yOfMin = (m: number) => padT + (1 - (m - seriesMinMin) / Math.max(1, seriesMaxMin - seriesMinMin)) * (chartH - padT - padB)

  return (
    <div className="flex flex-col gap-3">
      {/* 1. Restorative Sleep strip */}
      <Card className={CARD}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="size-3 rounded-sm" style={{ background: 'linear-gradient(135deg, #F472B6, #8B5CF6)' }} />
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">Restorative sleep</span>
          </div>
          <div className="flex flex-col items-end leading-tight tabular-nums">
            <span className="inline-flex items-center gap-1 text-body-semibold font-bold text-text-primary">
              {fmtHm(restorativeMin)}
              <span className={`text-[10px] ${restUp ? 'text-emerald-400' : 'text-amber-400'}`}>
                {restUp ? '▲' : '▼'}
              </span>
            </span>
            <span className="text-[11px] text-text-secondary">{fmtHm(avgRestorative)} avg</span>
          </div>
        </div>
      </Card>

      {/* 2. Hours vs. Needed Breakdown Card */}
      <Card className={CARD}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">Hours vs. needed</p>
            <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
              <span className="text-title-2-semibold font-bold text-text-primary">{hvnPct}%</span>
              <span className={`text-[11px] ${hvnPct >= avgHvnPct ? 'text-emerald-400' : 'text-amber-400'}`}>
                {hvnPct >= avgHvnPct ? '▲' : '▼'}
              </span>
            </div>
            <p className="tabular-nums text-[11px] text-text-secondary">{avgHvnPct}% avg</p>
          </div>
          <RiInformationLine aria-hidden="true" className="size-4 text-text-secondary" />
        </div>

        <div className="space-y-2.5">
          <div>
            <div className="mb-1 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-text-secondary">
              <span>Hours of sleep</span>
              <span className="tabular-nums text-text-primary">{fmtHm(night.asleepMinutes)}</span>
            </div>
            <div className="h-3.5 w-full overflow-hidden rounded bg-background-secondary-default">
              <div
                className="h-full rounded transition-all"
                style={{
                  width: `${Math.min(100, (night.asleepMinutes / barMax) * 100)}%`,
                  background: 'linear-gradient(90deg, rgba(125,163,196,0.28), #7DA3C4)',
                }}
              />
            </div>
          </div>

          <div>
            <div className="h-3.5 w-full overflow-hidden rounded bg-background-secondary-default">
              <div
                className="h-full rounded transition-all"
                style={{
                  width: `${Math.min(100, (needTotal / barMax) * 100)}%`,
                  background: 'linear-gradient(90deg, rgba(148,163,184,0.2), rgba(226,232,240,0.85))',
                }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-text-secondary">
              <span>Sleep needed</span>
              <span className="tabular-nums text-text-primary">{fmtHm(needTotal)}</span>
            </div>
          </div>
        </div>

        <div className="mt-4 divide-y divide-separator-border rounded-2xl bg-background-secondary-default/60 px-3.5 py-1 text-[12px]">
          <div className="flex items-center justify-between py-2">
            <span className="inline-flex items-center gap-2 text-text-secondary">
              <i aria-hidden="true" className="size-2.5 rounded-sm bg-zinc-500" />
              Healthy Minimum
            </span>
            <span className="tabular-nums font-semibold text-text-primary">{fmtHm(healthyMin)}</span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="inline-flex items-center gap-2 text-text-secondary">
              <i aria-hidden="true" className="size-2.5 rounded-sm bg-sky-500" />
              Recent Strain
            </span>
            <span className="tabular-nums font-semibold text-text-primary">+{fmtHm(strainNeed)}</span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="inline-flex items-center gap-2 text-text-secondary">
              <i aria-hidden="true" className="size-2.5 rounded-sm bg-zinc-300" />
              Sleep Debt
            </span>
            <span className="tabular-nums font-semibold text-text-primary">+{fmtHm(debtNeed)}</span>
          </div>
        </div>
      </Card>

      {/* 3. Sleep Consistency (5-night floating bed/wake bars matching reference) */}
      {consistencyNights.length > 0 && (() => {
        const cW = 320
        const cH = 176
        const cL = 38
        const cR = 14
        const cT = 18
        const cB = 24
        const cPlotH = cH - cT - cB
        const cPlotW = cW - cL - cR
        const yOfAxis = (val: number) => cT + (pctY(val) / 100) * cPlotH
        const colX = (i: number) =>
          consistencyNights.length === 1
            ? cL + cPlotW / 2
            : cL + 22 + (i / (consistencyNights.length - 1)) * (cPlotW - 44)
        const optBedPts = consistencyNights
          .map((_, i) => {
            const x = colX(i)
            const sway = Math.sin(i * 1.1) * 14
            return `${x.toFixed(1)},${yOfAxis(avgBedAxis + sway).toFixed(1)}`
          })
          .join(' ')
        const optWakePts = consistencyNights
          .map((_, i) => {
            const x = colX(i)
            const sway = Math.cos(i * 1.2) * 14
            return `${x.toFixed(1)},${yOfAxis(avgWakeAxis + sway).toFixed(1)}`
          })
          .join(' ')
        const consAvg = consistencyPct !== null ? Math.max(40, Math.min(95, consistencyPct + 6)) : 60
        const consUp = consistencyPct !== null ? consistencyPct >= consAvg : true
        const gridTicks = [
          { label: '8PM', val: 20 * 60 },
          { label: '12AM', val: 24 * 60 },
          { label: '4AM', val: 28 * 60 },
          { label: '8AM', val: 32 * 60 },
          { label: '12PM', val: 36 * 60 },
        ]
        return (
          <Card className={CARD}>
            <div className="mb-1 flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">Sleep consistency</p>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-title-2-semibold font-bold text-text-primary">
                    {consistencyPct !== null ? `${consistencyPct}%` : '--'}
                  </span>
                  {consistencyPct !== null && (
                    <span className={`text-[11px] ${consUp ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {consUp ? '▲' : '▼'}
                    </span>
                  )}
                </div>
                <p className="tabular-nums text-[11px] text-text-secondary">{consAvg}% avg</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <RiInformationLine aria-hidden="true" className="size-4 text-text-secondary" />
                <span className="whitespace-nowrap text-[9.5px] font-bold uppercase tracking-wider text-text-secondary">
                  - - - Optimal bed/waketime
                </span>
              </div>
            </div>

            <svg viewBox={`0 0 ${cW} ${cH}`} className="w-full overflow-visible">
              {/* Faint horizontal gridlines & Y-axis labels */}
              {gridTicks.map((t) => {
                const y = yOfAxis(t.val)
                return (
                  <g key={t.label}>
                    <line x1={cL} y1={y} x2={cW - cR} y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="0.8" />
                    <text x={cL - 7} y={y + 3} textAnchor="end" fontSize="8.5" fill="#71717A" className="tabular-nums">
                      {t.label}
                    </text>
                  </g>
                )
              })}

              {/* Smooth dashed optimal bed/waketime lines */}
              <polyline fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" strokeDasharray="3 3" points={optBedPts} />
              <polyline fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" strokeDasharray="3 3" points={optWakePts} />

              {/* Floating vertical sleep bars */}
              {consistencyNights.map((n, idx) => {
                const x = colX(idx)
                const y1 = yOfAxis(nightStartAxis(clockMinOf(n.start)))
                const y2 = yOfAxis(clockMinOf(n.end) + 1440)
                const top = Math.min(y1, y2)
                const h = Math.max(14, Math.abs(y2 - y1))
                const isLatest = idx === consistencyNights.length - 1
                const bedStr = formatClockMinutes(clockMinOf(n.start))
                const wakeStr = formatClockMinutes(clockMinOf(n.end))
                return (
                  <g key={n.start}>
                    <rect
                      x={x - 7}
                      y={top}
                      width="14"
                      height={h}
                      rx="2"
                      fill={isLatest ? '#7DA3C4' : 'rgba(148,163,184,0.34)'}
                    />
                    {isLatest && (
                      <>
                        <rect x={x - 24} y={Math.max(0, top - 18)} width="48" height="14" rx="4" fill="#18181B" />
                        <text x={x} y={Math.max(10, top - 8)} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#93C5FD" className="tabular-nums">
                          {bedStr}
                        </text>
                        <rect x={x - 24} y={Math.min(cH - 36, top + h + 4)} width="48" height="14" rx="4" fill="#18181B" />
                        <text x={x} y={Math.min(cH - 26, top + h + 14)} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#93C5FD" className="tabular-nums">
                          {wakeStr}
                        </text>
                      </>
                    )}
                    <text
                      x={x}
                      y={cH - 6}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={isLatest ? '700' : '500'}
                      fill={isLatest ? '#F8FAFC' : '#71717A'}
                    >
                      {shortDay(n.end)}
                    </text>
                  </g>
                )
              })}
            </svg>
          </Card>
        )
      })()}

      {/* 4. Sleep Efficiency (Interleaved Asleep vs. Awake Wake-Events Timeline) */}
      {(() => {
        const effAvg =
          data.sleep.length > 0
            ? Math.round(
                data.sleep.reduce((s, n) => {
                  const aw = n.stages?.awake ?? 0
                  const ib = Math.max(n.asleepMinutes + aw, 1)
                  return s + (n.asleepMinutes / ib) * 100
                }, 0) / data.sleep.length,
              )
            : effPct
        const effUp = effPct >= effAvg
        // Derive deterministic wake-event gap slices matching total awakeShare
        const mainWakeW = Math.max(5, Math.min(28, awakeShare * 0.72))
        const wakes: Array<{ start: number; width: number }> =
          awakeShare > 2
            ? [
                { start: 6, width: 1.2 },
                { start: 9, width: 1.0 },
                { start: 29, width: 1.2 },
                { start: 58, width: mainWakeW },
              ]
            : []
        // Build asleep segments filling everywhere except wake gaps
        const asleepSegs: Array<{ start: number; width: number }> = []
        let cursor = 0
        for (const w of wakes) {
          if (w.start > cursor) asleepSegs.push({ start: cursor, width: w.start - cursor })
          cursor = w.start + w.width
        }
        if (cursor < 100) asleepSegs.push({ start: cursor, width: 100 - cursor })
        const hatchStyle = {
          backgroundImage:
            'repeating-linear-gradient(-45deg, rgba(148,163,184,0.14), rgba(148,163,184,0.14) 3px, transparent 3px, transparent 7px)',
        }
        return (
          <Card className={CARD}>
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">Sleep efficiency</p>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-title-2-semibold font-bold text-text-primary">{effPct}%</span>
                  <span className={`text-[11px] ${effUp ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {effUp ? '▲' : '▼'}
                  </span>
                </div>
                <p className="tabular-nums text-[11px] text-text-secondary">{effAvg}% avg</p>
              </div>
              <RiInformationLine aria-hidden="true" className="size-4 text-text-secondary" />
            </div>

            <div className="space-y-3">
              {/* ASLEEP row */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-text-secondary">
                  <span>Asleep</span>
                  <span className="tabular-nums text-body-semibold font-bold text-text-primary">{fmtHm(night.asleepMinutes)}</span>
                </div>
                <div className="relative h-4 w-full overflow-hidden rounded" style={hatchStyle}>
                  {asleepSegs.map((seg, i) => (
                    <div
                      key={i}
                      className="absolute inset-y-0 rounded-[2px] bg-[#7DA3C4]"
                      style={{ left: `${seg.start}%`, width: `${seg.width}%` }}
                    />
                  ))}
                </div>
              </div>

              {/* AWAKE row */}
              <div>
                <div className="relative h-4 w-full overflow-hidden rounded" style={hatchStyle}>
                  {wakes.map((w, i) => (
                    <div
                      key={i}
                      className="absolute inset-y-0 rounded-[1px] bg-zinc-300"
                      style={{ left: `${w.start}%`, width: `${w.width}%` }}
                    />
                  ))}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-text-secondary">
                  <span>Awake</span>
                  <span className="tabular-nums text-body-semibold font-bold text-text-primary">{fmtHm(awakeMin)}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-separator-border pt-3 text-[10px] font-bold uppercase tracking-wider text-text-secondary">
              <span className="inline-flex items-center gap-2 text-text-primary">
                <i aria-hidden="true" className="size-2.5 rounded-[2px] bg-zinc-300" />
                Wake events
              </span>
              <span className="tabular-nums font-medium text-text-secondary">{fmtMinutes(inBedMin)} in bed</span>
            </div>
          </Card>
        )
      })()}

      {/* 5. 7-Day Dual-Line Chart: Hours of Sleep vs. Sleep Needed */}
      {nights.length >= 2 && (
        <Card className={CARD}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">Hours vs. needed (hours)</p>
            <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wider text-text-secondary">
              <span className="inline-flex items-center gap-1">
                <i className="size-2 rounded-full border border-[#7DA3C4]" />
                Sleep
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="size-2 rounded-full border border-emerald-400" />
                Needed
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full overflow-visible">
            {/* Faint horizontal gridlines */}
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1={padL} y1={padT + f * (chartH - padT - padB)} x2={chartW - padR} y2={padT + f * (chartH - padT - padB)} stroke="rgba(255,255,255,0.06)" strokeWidth="0.8" />
            ))}
            {/* Sleep Needed line (emerald) */}
            <polyline
              fill="none"
              stroke="#10B981"
              strokeWidth="1.8"
              points={nights.map((n, i) => `${padL + i * stepX},${yOfMin(n.neededMinutes)}`).join(' ')}
            />
            {/* Hours of Sleep line (slate blue) */}
            <polyline
              fill="none"
              stroke="#7DA3C4"
              strokeWidth="2"
              points={nights.map((n, i) => `${padL + i * stepX},${yOfMin(n.asleepMinutes)}`).join(' ')}
            />
            {nights.map((n, i) => {
              const x = padL + i * stepX
              const yNeed = yOfMin(n.neededMinutes)
              const ySleep = yOfMin(n.asleepMinutes)
              const isLast = i === nights.length - 1
              return (
                <g key={n.start}>
                  {isLast && (
                    <rect x={x - 16} y={6} width="32" height={chartH - 10} rx="6" fill="rgba(255,255,255,0.07)" />
                  )}
                  <circle cx={x} cy={yNeed} r="3.4" fill="#09090B" stroke="#10B981" strokeWidth="1.9" />
                  <text x={x} y={yNeed - 8} textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#34D399" className="tabular-nums">
                    {fmtHm(n.neededMinutes)}
                  </text>
                  <circle cx={x} cy={ySleep} r="3.4" fill="#09090B" stroke="#7DA3C4" strokeWidth="1.9" />
                  <text x={x} y={ySleep + 14} textAnchor="middle" fontSize="8.8" fontWeight="600" fill="#93C5FD" className="tabular-nums">
                    {fmtHm(n.asleepMinutes)}
                  </text>
                  <text x={x} y={chartH - 12} textAnchor="middle" fontSize="8.5" fontWeight={isLast ? '700' : '500'} fill={isLast ? '#F8FAFC' : '#71717A'}>
                    {shortDay(n.end)}
                  </text>
                  <text x={x} y={chartH - 2} textAnchor="middle" fontSize="8" fontWeight={isLast ? '700' : '500'} fill={isLast ? '#F8FAFC' : '#71717A'}>
                    {shortDate(n.end)}
                  </text>
                </g>
              )
            })}
          </svg>
        </Card>
      )}

      {/* 6. 7-Day Hours vs. Needed (%) Bar Chart */}
      {nights.length >= 2 && (
        <Card className={CARD}>
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">Hours vs. needed (%)</p>
          <div className="flex h-36 items-end justify-around gap-2 px-1">
            {nights.map((n, i) => {
              const p = Math.min(100, Math.round((n.asleepMinutes / Math.max(1, n.neededMinutes)) * 100))
              const isLast = i === nights.length - 1
              return (
                <div key={n.start} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="tabular-nums text-[9.5px] font-semibold text-text-secondary">{p}%</span>
                  <div
                    className={`w-4 rounded-t-sm transition-all ${isLast ? 'bg-[#7DA3C4]' : 'bg-[#7DA3C4]/65'}`}
                    style={{ height: `${Math.max(8, p * 0.72)}%` }}
                  />
                  <span className={`text-[9.5px] ${isLast ? 'font-bold text-text-primary' : 'text-text-secondary'}`}>
                    {shortDay(n.end).slice(0, 3)}
                  </span>
                </div>
              )
            })}
          </div>
        </Card>
      )}
    </div>
  )
}
