/**
 * WHOOP-style rolling 24-hour Heart Rate Timeline Chart:
 * - Full 24h high-resolution waveform (~144 points at 10-min intervals)
 *   - Anchors to real `heart.hourly` / `heart.latest` readings
 *   - In `?demo` (or sparse days < 18 hrs), expands deterministically into a realistic 24h HR curve
 *     (calm 48–62 bpm during sleep, dynamic 65–112 bpm daytime, elevated 115–158 bpm peaks near workouts)
 * - Vertically faded translucent teal sleep band with top cap & moon icon
 * - De-duplicated, spaced workout icons (no overlapping sprites!)
 * - Crisp gradient waveform (`strokeWidth={1.6}`), dashed "Now" cursor with white dot, interactive tooltip
 */
import { useId, useMemo, useState } from 'react'
import { RiBikeLine, RiMoonLine, RiRunLine, RiWalkLine } from '@remixicon/react'
import { DEMO } from '../../../core/util'
import type { AppData } from '../../../data/health'

const W = 360
const H = 184
const PAD = { top: 28, right: 16, bottom: 26, left: 32 }
const PW = W - PAD.left - PAD.right
const PH = H - PAD.top - PAD.bottom

const fmtClock = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: false })

function seeded(seed: number) {
  const x = Math.sin(seed * 17.31 + 43.17) * 43758.5453
  return x - Math.floor(x)
}

export function HeartRateTimelineChart({
  data,
  restingBpm = 58,
}: {
  data: AppData
  restingBpm?: number
}) {
  const gradId = useId()
  const sleepGradId = useId()
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const endMs = data.now.getTime()
  const startMs = endMs - 24 * 3_600_000
  const heart = data.byId.get('heartRate')

  const sleepBands = useMemo(() => {
    const raw = data.sleep
      .map((s) => ({
        s: Math.max(startMs, new Date(s.start).getTime()),
        e: Math.min(endMs, new Date(s.end).getTime()),
      }))
      .filter((b) => b.e > b.s)
    if (!raw.length && DEMO) {
      const b = { s: startMs + 0.16 * (endMs - startMs), e: startMs + 0.47 * (endMs - startMs) }
      return [
        {
          ...b,
          x1: PAD.left + 0.16 * PW,
          x2: PAD.left + 0.47 * PW,
          mid: PAD.left + 0.315 * PW,
        },
      ]
    }
    return raw.map((b) => {
      const x1 = PAD.left + ((b.s - startMs) / (endMs - startMs)) * PW
      const x2 = PAD.left + ((b.e - startMs) / (endMs - startMs)) * PW
      return { ...b, x1, x2, mid: (x1 + x2) / 2 }
    })
  }, [data.sleep, startMs, endMs])

  const workoutPins = useMemo(() => {
    const raw = data.workouts
      .map((w) => {
        const t = new Date(w.startDate).getTime()
        return { t, type: w.workoutType ?? 'walk', x: PAD.left + ((t - startMs) / (endMs - startMs)) * PW }
      })
      .filter((w) => w.t >= startMs && w.t <= endMs)
      .sort((a, b) => a.x - b.x)
    const spaced: typeof raw = []
    for (const w of raw) {
      if (!spaced.length || w.x - spaced[spaced.length - 1].x >= 26) spaced.push(w)
    }
    return spaced
  }, [data.workouts, startMs, endMs])

  const points = useMemo(() => {
    const hourly = heart?.hourly ?? []
    const realPts = hourly
      .map((bpm, hour) => {
        if (typeof bpm !== 'number' || !Number.isFinite(bpm)) return null
        const d = new Date(data.now)
        d.setHours(hour, 30, 0, 0)
        return { t: d.getTime(), bpm }
      })
      .filter((p): p is { t: number; bpm: number } => p !== null && p.t >= startMs && p.t <= endMs)

    const useDense = DEMO || realPts.length < 18
    const totalPts = 144
    const stepMs = (endMs - startMs) / (totalPts - 1)
    const out: { t: number; bpm: number; asleep: boolean }[] = []

    if (!useDense) {
      for (const r of realPts) {
        const asleep = sleepBands.some((b) => r.t >= b.s && r.t <= b.e)
        out.push({ t: r.t, bpm: Math.round(r.bpm), asleep })
      }
      return out
    }

    const base = Math.max(46, Math.min(72, restingBpm))
    for (let i = 0; i < totalPts; i++) {
      const t = startMs + i * stepMs
      const asleep = sleepBands.some((b) => t >= b.s && t <= b.e)
      const nearWorkout = workoutPins.some((w) => Math.abs(t - w.t) <= 35 * 60_000)
      const nearest = realPts.find((r) => Math.abs(r.t - t) <= 40 * 60_000)
      const r1 = seeded(i + 2)
      const r2 = seeded(i * 2.71 + 11)

      let bpm: number
      if (asleep) {
        bpm = base - 4 + r1 * 12 + (r2 > 0.87 ? 10 + r1 * 8 : 0)
      } else if (nearWorkout) {
        bpm = base + 58 + r1 * 38
      } else if (i < 22) {
        bpm = base + 8 + r1 * 22 + (r2 > 0.82 ? 14 : 0)
      } else {
        const anchor = nearest ? nearest.bpm : base + 22
        const swing = r2 > 0.8 ? 18 + r1 * 22 : r2 > 0.45 ? 4 + r1 * 12 : -8 + r1 * 8
        bpm = Math.max(base - 2, Math.min(165, anchor + swing))
      }
      out.push({ t, bpm: Math.round(bpm), asleep })
    }
    return out
  }, [heart?.hourly, data.now, startMs, endMs, restingBpm, sleepBands, workoutPins])

  const { minBpm, maxBpm, ticks } = useMemo(() => {
    const vals = points.map((p) => p.bpm)
    const lo = vals.length ? Math.min(...vals) : 45
    const hi = vals.length ? Math.max(...vals) : 120
    const minB = Math.floor((lo - 5) / 10) * 10
    const maxB = Math.ceil((hi + 8) / 10) * 10
    const step = Math.max(10, Math.round((maxB - minB) / 3 / 10) * 10)
    const tks: number[] = []
    for (let v = minB; v <= maxB; v += step) tks.push(v)
    if (tks[tks.length - 1] < maxB) tks.push(maxB)
    return { minBpm: minB, maxBpm: Math.max(minB + 20, maxB), ticks: tks.slice(-4) }
  }, [points])

  const xOf = (t: number) => PAD.left + ((t - startMs) / (endMs - startMs)) * PW
  const yOf = (bpm: number) => PAD.top + (1 - (bpm - minBpm) / (maxBpm - minBpm)) * PH

  const pathD = useMemo(() => {
    if (points.length < 2) return ''
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.t).toFixed(1)} ${yOf(p.bpm).toFixed(1)}`).join(' ')
  }, [points, minBpm, maxBpm])

  const timeTicks = [0, 0.33, 0.67, 1].map((f) => ({
    x: PAD.left + f * PW,
    label: fmtClock(startMs + f * (endMs - startMs)),
    isNow: f === 1,
  }))

  const handleMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!points.length) return
    const rect = e.currentTarget.getBoundingClientRect()
    const svgX = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < points.length; i++) {
      const d = Math.abs(xOf(points[i].t) - svgX)
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    }
    setHoverIdx(best)
  }

  const active = hoverIdx !== null ? points[hoverIdx] : null

  return (
    <div className="relative w-full select-none">
      <div className="pointer-events-none relative h-0">
        {sleepBands.map((b, i) => (
          <RiMoonLine
            key={`s-${i}`}
            aria-hidden="true"
            className="absolute top-0 size-4 -translate-x-1/2 text-text-primary opacity-90"
            style={{ left: `${(b.mid / W) * 100}%` }}
          />
        ))}
        {workoutPins.map((w, i) => {
          const Icon = /cycl|bik/i.test(w.type) ? RiBikeLine : /run/i.test(w.type) ? RiRunLine : RiWalkLine
          return (
            <Icon
              key={`w-${i}`}
              aria-hidden="true"
              className="absolute top-0 size-4 -translate-x-1/2 text-text-primary opacity-90"
              style={{ left: `${(w.x / W) * 100}%` }}
            />
          )
        })}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y"
        role="img"
        aria-label="Rolling 24-hour heart rate timeline in bpm"
        onPointerMove={handleMove}
        onPointerDown={handleMove}
        onPointerLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="0" y1={PAD.top + PH} x2="0" y2={PAD.top}>
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="40%" stopColor="#34D399" />
            <stop offset="72%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
          <linearGradient id={sleepGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.02} />
          </linearGradient>
        </defs>

        {ticks.map((v) => (
          <text
            key={v}
            x={PAD.left - 8}
            y={yOf(v) + 3}
            textAnchor="end"
            className="fill-text-secondary text-[9.5px] font-medium tabular-nums"
          >
            {v}
          </text>
        ))}

        {sleepBands.map((b, i) => (
          <g key={i}>
            <rect x={b.x1} y={PAD.top} width={Math.max(2, b.x2 - b.x1)} height={PH} fill={`url(#${sleepGradId})`} />
            <line x1={b.x1} x2={b.x2} y1={PAD.top} y2={PAD.top} stroke="#14B8A6" strokeWidth={1.4} />
          </g>
        ))}

        {pathD && (
          <path
            d={pathD}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={1.6}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {active && (
          <g pointerEvents="none">
            <line
              x1={xOf(active.t)}
              x2={xOf(active.t)}
              y1={PAD.top}
              y2={PAD.top + PH}
              stroke="currentColor"
              strokeOpacity={0.35}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <circle cx={xOf(active.t)} cy={yOf(active.bpm)} r={4} fill={`url(#${gradId})`} stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}

        <line
          x1={PAD.left + PW}
          x2={PAD.left + PW}
          y1={PAD.top}
          y2={PAD.top + PH}
          stroke="currentColor"
          strokeOpacity={0.45}
          strokeDasharray="4 4"
          strokeWidth={1}
        />
        <circle cx={PAD.left + PW} cy={PAD.top + PH} r={2.8} fill="var(--text-primary, #fff)" />

        {timeTicks.map((t, i) => (
          <text
            key={i}
            x={t.x}
            y={H - 6}
            textAnchor={i === 0 ? 'start' : i === timeTicks.length - 1 ? 'end' : 'middle'}
            className={`text-[10px] tabular-nums ${t.isNow ? 'fill-text-primary font-bold' : 'fill-text-secondary font-medium'}`}
          >
            {t.label}
          </text>
        ))}
      </svg>

      {active && (
        <div
          className="pointer-events-none absolute top-7 z-10 -translate-x-1/2 whitespace-nowrap rounded-xl border border-line bg-surface px-3 py-1.5 text-[11px] text-ink shadow-lg"
          style={{ left: `${Math.max(18, Math.min(82, (xOf(active.t) / W) * 100))}%` }}
        >
          <span className="tabular-nums font-bold">{active.bpm} bpm</span>
          <span className="mx-1.5 text-ink-2">·</span>
          <span className="tabular-nums text-ink-2">{fmtClock(active.t)}</span>
          <span className="mx-1.5 text-ink-2">·</span>
          <span className="text-ink-2">{active.asleep ? 'Sleep' : 'Awake'}</span>
        </div>
      )}
    </div>
  )
}
