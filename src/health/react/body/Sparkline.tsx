/** A thin line for a short run of readings (gaps are skipped), drawn as SVG. The figures are written next to it by whoever uses it. */
export function Sparkline({ series, label, tone = 'var(--h-body)' }: { series: (number | null)[]; label: string; tone?: string }) {
  const W = 300
  const H = 56
  const pad = 4
  const have = series.flatMap((v, i) => (v === null || !Number.isFinite(v) ? [] : [{ i, v }]))
  if (have.length < 2) return null
  const lo = Math.min(...have.map((p) => p.v))
  const hi = Math.max(...have.map((p) => p.v))
  const span = hi - lo || 1
  const x = (i: number) => pad + (i / Math.max(1, series.length - 1)) * (W - pad * 2)
  const y = (v: number) => H - pad - ((v - lo) / span) * (H - pad * 2)
  const path = have.map((p, n) => `${n ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ')
  const last = have[have.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="mt-2 h-auto w-full overflow-visible">
      <path d={path} fill="none" stroke={tone} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(last.i)} cy={y(last.v)} r="3.5" fill={tone} />
    </svg>
  )
}
