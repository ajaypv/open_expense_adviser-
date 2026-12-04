import type { AppData } from '../../data/health'
import { MIN_DAYS, impacts } from '../../data/impacts'
import { fmtMinutes } from '../../data/metrics'
import { CardHead, KitCard, Sub } from './primitives'
import { STATUS_TONE } from './tones'
import { useVersion } from './useVersion'

/**
 * "What affects your sleep": the habits from the daily check-in whose next night or next morning looked different in the person's own
 * numbers (less sleep, a higher resting heart rate). Says plainly when nothing stands out yet and how many days a habit needs, and that
 * a pattern is not a cause. Nothing without the 30-day trends. Redraws when a check-in answer changes.
 */
export function ImpactsCard({ data }: { data: AppData }) {
  useVersion()
  if (!data.insights?.trends) return null
  const list = impacts(data)
  return (
    <KitCard slug="sleep">
      <CardHead icon="trend" label="What affects your sleep" slug="sleep" />
      {!list.length ? (
        <Sub>{`Nothing stands out yet. Answer the daily check-in on Home. A habit needs at least ${MIN_DAYS} days with it and ${MIN_DAYS} without before it shows here.`}</Sub>
      ) : (
        <>
          <ul className="mt-2">
            {list.map((i) => {
              const bits: string[] = []
              if (i.sleep !== null) bits.push(`${fmtMinutes(Math.abs(i.sleep))} ${i.sleep < 0 ? 'less' : 'more'} sleep`)
              if (i.resting !== null) bits.push(`resting heart rate ${Math.abs(i.resting).toFixed(1)} bpm ${i.resting > 0 ? 'higher' : 'lower'}`)
              const worse = (i.sleep ?? 0) < 0 || (i.resting ?? 0) > 0
              return (
                <li key={i.key} className="grid gap-0.5 border-b border-line border-l-[3px] py-3 pl-3.5 last:border-b-0" style={{ borderLeftColor: worse ? STATUS_TONE.warn : STATUS_TONE.good }}>
                  <b className="font-semibold text-ink">{i.label}</b>
                  <span className="text-ink-2">{`Next day: ${bits.join(', ')}.`}</span>
                  <small className="text-sm text-muted">{`${i.nWith} days with, ${i.nWithout} without`}</small>
                </li>
              )
            })}
          </ul>
          <Sub>A pattern in your own numbers. It may be linked, and it does not prove a cause.</Sub>
        </>
      )}
    </KitCard>
  )
}
