const W = 300
const H = 56

export interface SparkProps {
  /** One value for each day, oldest first. `null` is a day with no reading: the line has a gap there. */
  values: (number | null)[]
  /** What the chart shows, for a screen reader ("Resting heart rate, last 30 days"). The latest figure should be written next to it. */
  label: string
  /** The person's usual range, drawn as a soft band behind the line. */
  band?: { lo: number; hi: number } | null
  /** The colour of the line, as a CSS value. Defaults to the colour of the card it sits in (`--c`). */
  tone?: string
  className?: string
}

/**
 * A small line chart with gaps allowed, as inline SVG. A reading with no neighbours (or the latest one) gets a dot, and when there are
 * few readings every one does, so nothing vanishes. Use it under a figure on a card, as the 30-day trends do.
 */
export function Spark({ values, label, band, tone = 'var(--c, var(--h-heart))', className = '' }: SparkProps) {
  const have = values.filter((v): v is number => v !== null)
  const cls = `mt-2.5 h-auto w-full overflow-visible ${className}`
  if (!have.length) return <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className={cls} />

  let lo = Math.min(...have, ...(band ? [band.lo] : []))
  let hi = Math.max(...have, ...(band ? [band.hi] : []))
  if (hi - lo < 1e-6) {
    lo -= 1
    hi += 1
  }
  const pad = (hi - lo) * 0.15
  lo -= pad
  hi += pad
  const x = (i: number) => 6 + (i / Math.max(1, values.length - 1)) * (W - 12)
  const y = (v: number) => H - 6 - ((v - lo) / (hi - lo)) * (H - 12)

  let d = ''
  let pen = false
  values.forEach((v, i) => {
    if (v === null) {
      pen = false
      return
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`
    pen = true
  })

  // A reading on its own would vanish, so every reading gets a dot when there are few.
  const dots = values.flatMap((v, i) => {
    if (v === null) return []
    const lonely = values[i - 1] == null && values[i + 1] == null
    const last = i === values.length - 1 || values.slice(i + 1).every((n) => n === null)
    if (!lonely && !last && have.length > 12) return []
    return [{ i, v, last }]
  })

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className={cls}>
      {band && (
        <rect x={0} width={W} y={y(band.hi).toFixed(1)} height={Math.max(2, y(band.lo) - y(band.hi)).toFixed(1)} rx={6} opacity={0.13} style={{ fill: tone }} data-testid="spark-band" />
      )}
      <path d={d} fill="none" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" style={{ stroke: tone }} />
      {dots.map(({ i, v, last }) => (
        <circle key={i} cx={x(i).toFixed(1)} cy={y(v).toFixed(1)} r={last ? 4 : 3} strokeWidth={2} style={{ fill: last ? tone : 'var(--surface)', stroke: tone }} />
      ))}
    </svg>
  )
}
