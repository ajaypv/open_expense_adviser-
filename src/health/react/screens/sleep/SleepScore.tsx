import type { AppData } from '../../../data/health'
import { SLEEP_TARGET, sleepLabel } from '../../../data/insights'
import { DetailBlock } from '../../kit/detail'
import { hm } from '../../kit/format'
import { InfoButton } from '../../kit/InfoButton'

/**
 * The sleep score the app works out, at the foot of the Sleep page, in the same flat layout as the night above it: the score and its word,
 * then one short row for each thing that made it (what it is, how it went, a thin bar), and a single line about the week. No card, no
 * paragraphs of small print: the one sentence that matters (it is this app's estimate, not the watch's) is at the end. Nothing when there is
 * no sleep score.
 */
export function SleepScore({ data }: { data: AppData }) {
  const s = data.insights?.sleep
  if (!s) return null
  const latest = data.sleep[0]
  const when = latest ? new Date(latest.end).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' }) : null
  const week = s.avg7 === null ? null : `Over the last 7 nights you averaged ${hm(s.avg7)}${s.debt7 > 30 ? `, ${hm(s.debt7)} short of ${SLEEP_TARGET / 60} hours in total` : ', right on target'}.`
  return (
    <DetailBlock title="Sleep score">
      <div className="mt-3 flex items-center gap-2">
        <span className="num text-[2.75rem] font-medium leading-none tracking-[-0.02em] text-[var(--h-sleep)]">{s.score}</span>
        <span className="text-[1.0625rem] text-ink-2">out of 100</span>
        <span className="ml-auto rounded-full bg-surface-2 px-3 py-1 text-sm font-medium text-ink">{sleepLabel(s.score)}</span>
        <InfoButton info="sleepScore" />
      </div>
      {when && <p className="mt-1 text-[0.9375rem] text-ink-2">{`For the night that ended ${when}`}</p>}

      <ul className="mt-6 grid gap-6">
        {s.parts.map((p) => (
          <li key={p.name}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[1.0625rem] font-medium leading-snug text-ink">{p.name}</p>
              <span className="num shrink-0 text-base text-ink-2">{`${Math.round(p.points)} / ${p.of}`}</span>
            </div>
            <p className="text-[0.9375rem] leading-snug text-ink-2">{p.text}</p>
            <div aria-hidden="true" className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full" style={{ width: `${Math.max(3, Math.min(100, (p.points / p.of) * 100))}%`, background: 'var(--h-sleep)' }} />
            </div>
          </li>
        ))}
      </ul>

      {week && <p className="mt-7 text-[1.0625rem] leading-snug text-ink">{week}</p>}
      <p className="mt-3 text-[0.9375rem] leading-snug text-ink-2">An estimate worked out by this app, not the score from your watch.</p>
    </DetailBlock>
  )
}
