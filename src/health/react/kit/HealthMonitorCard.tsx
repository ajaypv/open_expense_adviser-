import type { AppData } from '../../data/health'
import type { InfoKey } from '../../data/info'
import { STATUS_TEXT, fmtVital, vitals } from '../../data/vitals'
import type { Vital } from '../../data/vitals'
import { InfoButton } from './InfoButton'
import { CardHead, KitCard, Sub } from './primitives'
import { STATUS_TONE } from './tones'

const TONE = { good: STATUS_TONE.good, warn: STATUS_TONE.warn, muted: 'var(--ink-2)' } as const

/** The reading as a dot on a bar, with the shaded band of the person's own usual range behind it. */
export function VitalRangeBar({ v, color = TONE[v.tone] }: { v: Vital; color?: string }) {
  const have = v.series.filter((x): x is number => x !== null)
  const pts = [...have, ...(v.range ? [v.range.lo, v.range.hi] : [])]
  let lo = Math.min(...pts)
  let hi = Math.max(...pts)
  const pad = Math.max((hi - lo) * 0.12, 0.5)
  lo -= pad
  hi += pad
  const pos = (x: number) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100))
  return (
    <div aria-hidden="true" className="relative mt-2.5 h-2.5 rounded-full bg-surface-2">
      {v.range && (
        <i
          data-testid="hm-band"
          className="absolute inset-y-0 rounded-full bg-ink/20"
          style={{ left: `${pos(v.range.lo).toFixed(1)}%`, width: `${(pos(v.range.hi) - pos(v.range.lo)).toFixed(1)}%` }}
        />
      )}
      <i className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_0_2px_var(--surface)]" style={{ left: `${pos(v.value).toFixed(1)}%`, background: color }} />
    </div>
  )
}

function Row({ v }: { v: Vital }) {
  const usual = v.range ? `Usual ${fmtVital(v.range.lo, v.digits)} to ${fmtVital(v.range.hi, v.digits)} ${v.unit}` : `${v.left} more ${v.left === 1 ? 'day' : 'days'} of readings`
  return (
    <li>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1 font-medium text-ink">
          {v.label}
          <InfoButton info={v.id as InfoKey} />
        </span>
        <span className="tabular-nums text-ink">
          <b className="text-lg font-bold">{fmtVital(v.value, v.digits)}</b>
          <small className="text-ink-2"> {v.unit}</small>
        </span>
      </div>
      <VitalRangeBar v={v} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-0.5 text-sm font-medium text-ink">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ background: TONE[v.tone] }} />
          {v.status ? STATUS_TEXT[v.status] : 'Calibrating'}
        </span>
        <small className="text-sm text-ink-2">{usual}</small>
      </div>
    </li>
  )
}

/**
 * The Health Monitor: resting heart rate, heart rate variability, breathing rate and blood oxygen, each as a dot on a bar with the shaded
 * band of the person's own usual range behind it, and a headline that says how many are in range. Until there is about a week of readings
 * it says it is still calibrating. Nothing when none of the four has readings.
 */
export function HealthMonitorCard({ data }: { data: AppData }) {
  const vs = vitals(data)
  if (!vs.length) return null
  const ranged = vs.filter((v) => v.range)
  const within = ranged.filter((v) => v.status === 'within').length
  const allIn = ranged.length > 0 && within === ranged.length
  const head = ranged.length ? (allIn ? 'All in your range' : `${within} of ${ranged.length} in your range`) : 'Calibrating'
  return (
    <KitCard slug="heart">
      <CardHead icon="pulse" label="Health monitor" slug="heart" />
      <p className="mt-2 type-greeting text-ink">{head}</p>
      <Sub>{ranged.length ? 'Each figure is the latest day (a daily average) against your own usual range over the last 30 days. The single latest reading at the top of the page can differ.' : 'Needs about a week of readings to learn what is usual for you.'}</Sub>
      <ul className="mt-4 grid gap-5">
        {vs.map((v) => (
          <Row key={v.id} v={v} />
        ))}
      </ul>
    </KitCard>
  )
}
