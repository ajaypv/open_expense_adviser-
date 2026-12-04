import type { AppData } from '../../data/health'
import { fmtMinutes } from '../../data/metrics'
import { clock, sleepNeed } from '../../data/sleepNeed'
import { CardHead, KitCard, PBar, Source, Sub, Value } from './primitives'

function Row({ name, value, strong = false }: { name: string; value: string; strong?: boolean }) {
  return (
    <li className={`flex items-baseline justify-between gap-3 py-2 ${strong ? 'border-t border-line font-semibold text-ink' : 'text-ink-2'}`}>
      <span>{name}</span>
      <b className="tabular-nums text-ink">{value}</b>
    </li>
  )
}

/**
 * "Tonight" on the Sleep page: a suggested bedtime (or just the sleep to aim for when there are no earlier nights to learn a wake-up time
 * from), how the amount of sleep is worked out (baseline plus a catch-up), and last night against it. Nothing without a sleep record.
 */
export function SleepNeedCard({ data }: { data: AppData }) {
  const n = sleepNeed(data)
  if (!n) return null
  const pct = Math.min(100, Math.round((n.lastAsleep / n.needed) * 100))
  const sub = n.bedtime !== null && n.wake !== null ? `For ${fmtMinutes(n.needed)} of sleep and your usual ${clock(n.wake)} wake-up.` : `Aim for ${fmtMinutes(n.needed)} tonight.`
  return (
    <KitCard slug="sleep">
      <CardHead icon="bed" label="Tonight" slug="sleep" info="sleepNeed" />
      {n.bedtime !== null ? <Value text={clock(n.bedtime)} unit="bedtime" /> : <Value text={fmtMinutes(n.needed)} unit="of sleep" />}
      <Sub>{sub}</Sub>
      <ul className="mt-3 text-[0.9375rem]">
        <Row name="Baseline" value={fmtMinutes(n.baseline)} />
        <Row name="Catch-up from this week" value={n.catchUp > 0 ? `+${fmtMinutes(n.catchUp)}` : 'None needed'} />
        <Row name="Sleep needed" value={fmtMinutes(n.needed)} strong />
      </ul>
      <div className="mt-3 flex items-baseline justify-between gap-3 text-[0.9375rem]">
        <span className="text-ink-2">Last night</span>
        <b className="tabular-nums text-ink">{`${fmtMinutes(n.lastAsleep)} of ${fmtMinutes(n.needed)}`}</b>
      </div>
      <PBar pct={pct} label={`Last night, ${pct}% of the sleep needed`} />
      <Source>Catch-up is a quarter of the sleep you missed over the last 7 nights, up to 1 hour. Naps are not counted. A rough guide, not medical advice.</Source>
    </KitCard>
  )
}
