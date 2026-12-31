/**
 * Reusable horizontal baseline range slider (min — ● — max) used across
 * Live Vitals cards (RHR, HRV, SpO2, Respiratory Rate), Body Comp, Labs, and CBC Report.
 */
export function RangeSlider({
  value,
  lo,
  hi,
  tone = 'good',
}: {
  value: number
  lo: number
  hi: number
  tone?: 'good' | 'warn' | 'bad' | 'muted'
}) {
  const span = Math.max(0.0001, hi - lo)
  const pad = span * 0.35
  const min = lo - pad
  const max = hi + pad
  const pct = Math.max(4, Math.min(96, ((value - min) / (max - min)) * 100))
  const loPct = ((lo - min) / (max - min)) * 100
  const hiPct = ((hi - min) / (max - min)) * 100

  const dotColor =
    tone === 'good'
      ? 'var(--health-recovery, #2E947F)'
      : tone === 'warn'
        ? 'var(--h-nutrition, #E07A2E)'
        : tone === 'bad'
          ? 'var(--danger, #EF4444)'
          : 'var(--ink-2)'

  return (
    <div className="relative h-2.5 w-full rounded-full bg-background-secondary-default" aria-hidden="true">
      {/* Optimal range zone */}
      <div
        className="absolute inset-y-0 rounded-full"
        style={{
          left: `${loPct}%`,
          width: `${Math.max(8, hiPct - loPct)}%`,
          backgroundColor: 'color-mix(in srgb, var(--health-recovery, #2E947F) 24%, transparent)',
        }}
      />
      {/* Marker pin */}
      <span
        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface shadow-sm transition-all duration-300"
        style={{ left: `${pct}%`, backgroundColor: dotColor }}
      />
    </div>
  )
}
