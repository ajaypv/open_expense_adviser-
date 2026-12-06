import { useState } from 'react'
import { SPAN_DAYS, distanceIn, kmText, type Span } from '../../../data/walkDistance'
import { currentWalking, stepGoal } from '../../../data/walking'
import { DetailBlock, DetailLine } from '../../kit/detail'
import { useVersion } from '../../kit/useVersion'
import { HSegmented } from '../../ui'

const OPTIONS: [Span, string][] = [['today', 'Today'], ['week', 'Week'], ['month', 'Month']]
const SPAN_WORD: Record<Span, string> = { today: 'today', week: 'in the last 7 days', month: 'in the last 30 days' }
const dayName = (d: Date) => d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })

/**
 * How far was walked: one big figure in kilometres for today, the last 7 days or the last 30 (a switch picks), with a column for each day of
 * the week or month under it, and plain lines for the daily average and the days walked. The distance is what Health Connect measured; where
 * it has none the figure comes from the steps and the person's own stride, and the page says so. Nothing when there is no walking at all.
 */
export function WalkDistance() {
  useVersion() // walking is read again when it changes
  const [span, setSpan] = useState<Span>('today')
  const w = currentWalking()
  if (!w || !w.days.some((x) => (x.steps ?? 0) > 0 || (x.meters ?? 0) > 0)) return null
  const dist = distanceIn(w.days, SPAN_DAYS[span])
  const days = w.days.slice(-SPAN_DAYS[span])
  const max = Math.max(0.001, ...dist.perDay)
  const goalKm = (stepGoal() * dist.stride) / 1000

  return (
    <DetailBlock title="How far you walked">
      <div className="mt-4">
        <HSegmented<Span> label="Distance range" options={OPTIONS} value={span} onChange={setSpan} />
      </div>
      <p className="mt-5 flex items-baseline gap-2" aria-live="polite">
        <b className="num text-[2.75rem] font-medium leading-none tracking-[-0.02em] text-[var(--h-activity)]">{kmText(dist.km).replace(' km', '')}</b>
        <span className="text-[1.0625rem] text-ink-2">{`km ${SPAN_WORD[span]}`}</span>
      </p>

      {span !== 'today' && (
        <>
          <p className="mt-4 text-[0.9375rem] text-ink-2">Kilometres each day</p>
          <ul aria-label={`Kilometres walked each day, ${SPAN_WORD[span]}`} className={`mt-2 flex items-end ${span === 'week' ? 'gap-2' : 'gap-[3px]'}`}>
            {dist.perDay.map((km, i) => {
              const date = days[i].date
              const last = i === dist.perDay.length - 1
              return (
                <li key={i} aria-label={`${dayName(date)}: ${kmText(km)}`} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  {/* The week has room for the figure over each column; the month turns it on its side. */}
                  {span === 'week' ? (
                    <span aria-hidden="true" className={`num text-xs ${last ? 'font-semibold text-ink' : 'text-ink-2'}`}>
                      {km > 0 ? km.toFixed(1) : '0'}
                    </span>
                  ) : (
                    <span aria-hidden="true" className={`num flex h-8 items-end text-[0.625rem] leading-none [writing-mode:vertical-rl] rotate-180 ${last ? 'font-semibold text-ink' : 'text-ink-2'}`}>
                      {km > 0 ? km.toFixed(1) : ''}
                    </span>
                  )}
                  <span aria-hidden="true" className="flex h-20 w-full items-end rounded-sm bg-surface-2">
                    <span className="block w-full rounded-sm" style={{ height: `${km > 0 ? Math.max(6, (km / max) * 100) : 0}%`, background: 'var(--h-activity)', opacity: last ? 1 : 0.55 }} />
                  </span>
                  {span === 'week' && (
                    <span aria-hidden="true" className="text-xs text-ink-2">
                      {date.toLocaleDateString([], { weekday: 'narrow' })}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
          {span === 'month' && (
            <p aria-hidden="true" className="mt-1 flex justify-between text-xs text-ink-2">
              <span>{days[0].date.toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>
              <span>Today</span>
            </p>
          )}
        </>
      )}

      <div className="mt-3">
        {span === 'today' ? (
          <DetailLine icon="walk" title="Your step goal" sub={`About ${kmText(goalKm)} at ${stepGoal().toLocaleString()} steps`} value={dist.km >= goalKm ? 'Reached' : `${kmText(Math.max(0, goalKm - dist.km))} to go`} />
        ) : (
          <>
            <DetailLine icon="walk" title="A day on average" sub={`Over ${dist.active} ${dist.active === 1 ? 'day' : 'days'} you walked`} value={kmText(dist.avg)} />
            <DetailLine icon="check" title="Days walked" sub={span === 'week' ? 'Of the last 7' : 'Of the last 30'} value={`${dist.active}`} />
          </>
        )}
      </div>
      {dist.estimated && <p className="mt-1 text-[0.9375rem] leading-snug text-ink-2">{`Worked out from your steps at about ${(Math.round(dist.stride * 100) / 100).toString()} m a step: your watch has not shared a distance.`}</p>}
    </DetailBlock>
  )
}
