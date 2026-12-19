import { DAY, dayKey } from '../../core/util'
import type { TabId } from '../../core/store'
import type { AppData } from '../../data/health'
import { LEVELS, levelOf } from '../../data/stress'
import { useHealthUi } from '../HealthUi'
import { HButton } from '../ui'
import { BarStrip } from './components'
import { CardHead, KitCard, Legend, Source, Sub, Value } from './primitives'
import { LEVEL_TONE } from './tones'

const hourLabel = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric' }).toLowerCase()

/** Bars coloured by level. Day view: one bar per hour of today. Range view: one per day. */
function StressBars({ d }: { d: AppData }) {
  const s = d.stress!
  const bar = (score: number | null, asleep = false) =>
    score === null ? { height: 8, kind: asleep ? ('asleep' as const) : ('empty' as const) } : { height: Math.max(14, score), tone: LEVEL_TONE[levelOf(score)], kind: 'last' as const }
  const bars = []
  if (d.days === 1) {
    const today = dayKey(d.now)
    const byHour = new Map(s.hours.filter((h) => dayKey(h.start) === today).map((h) => [new Date(h.start).getHours(), h]))
    for (let h = 0; h < 24; h++) {
      const x = byHour.get(h)
      bars.push(bar(x ? x.score : null, x?.asleep))
    }
  } else {
    const byDay = new Map(s.days.map((x) => [x.date, x.score]))
    for (let i = 0; i < d.days; i++) bars.push(bar(byDay.get(dayKey(new Date(d.now.getTime() - (d.days - 1 - i) * DAY))) ?? null))
  }
  return <BarStrip bars={bars} label={d.days === 1 ? 'Estimated body stress by hour, today' : `Estimated body stress each day, last ${d.days} days`} />
}

export interface StressCardProps {
  data: AppData
  /** The Home version: no legend, no breathing button, no footnote. */
  compact?: boolean
  /** Makes the card a shortcut to this tab. */
  go?: TabId
  goLabel?: string
}

/**
 * The estimated body stress: the level in words and as a number out of 100, today by hour (or each day over a longer range) as bars, the
 * level colours written out, a button for two minutes of guided breathing, and where the number comes from. Nothing when there is no
 * heart rate to work from. The estimate comes from the app's own reading of heart rate against the resting rate, not from the watch.
 */
export function StressCard({ data: d, compact = false, go, goLabel }: StressCardProps) {
  const { openSheet } = useHealthUi()
  const s = d.stress
  if (!s) return null
  const headline = d.days === 1 ? s.now?.score : s.days.length ? Math.round(s.days.reduce((a, x) => a + x.score, 0) / s.days.length) : undefined

  if (headline === undefined) {
    return (
      <KitCard slug="stress" go={go} goLabel={goLabel}>
        <CardHead icon="brain" label="Body stress · estimated" slug="stress" info="stress" />
        <Value text="Not enough calm time" unit="" />
        <Sub>Needs a few hours when you were awake and sitting still, with heart rate recorded.</Sub>
      </KitCard>
    )
  }
  const level = levelOf(headline)
  const sub =
    d.days === 1
      ? `${s.now ? `as of ${hourLabel(s.now.at)}` : ''}${s.today !== null ? ` · today so far ${s.today}` : ''}`
      : `average of ${s.days.length} ${s.days.length === 1 ? 'day' : 'days'}`
  return (
    <KitCard slug="stress" go={go} goLabel={goLabel ?? (go ? 'Estimated body stress, open Heart' : undefined)}>
      <CardHead icon="brain" label="Body stress · estimated" slug="stress" info="stress" />
      <Value text={LEVELS[level]} unit={`${headline} / 100`} tone={LEVEL_TONE[level]} />
      <Sub>{sub}</Sub>
      <StressBars d={d} />
      {d.days === 1 && <Sub>by hour, today. Gaps are sleep or moving about.</Sub>}
      {!compact && (
        <>
          <Legend items={LEVELS.map((name, i) => ({ label: name, tone: LEVEL_TONE[i] }))} />
          <div className="relative z-10 mt-3">
            <HButton tone="soft" onClick={() => openSheet('breathing')}>
              Breathe for 2 minutes
            </HButton>
          </div>
          <Source>
            {`Your heart rate compared with your ${s.baselineFrom === 'resting' ? 'resting rate' : 'lowest hours'} (${s.baseline} bpm), only in hours you were awake and still. It is not the stress score in Samsung Health: Samsung does not share that with other apps.`}
          </Source>
        </>
      )}
    </KitCard>
  )
}
