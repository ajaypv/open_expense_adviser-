import { DAY, dayKey } from '../../core/util'
import type { AppData } from '../../data/health'
import { spo2Level } from '../../data/spo2'
import { BarStrip } from './components'
import { CardHead, KitCard, Legend, Source, Sub, Value } from './primitives'
import { LEVEL_TONE } from './tones'

const pct = (v: number) => `${Math.round(v * 10) / 10}%`

/** 85% sits at the bottom of the bars and 100% at the top, so small dips are easy to see. */
const height = (v: number) => Math.max(10, Math.min(100, ((v - 85) / 15) * 100))

/**
 * Blood oxygen (SpO2): the latest reading, the average and the lowest one, what it was while asleep, and a strip of bars (the lowest
 * reading in each hour of today, or in each day over a longer range) with what the colours mean. Nothing when the watch gave no readings.
 */
export function Spo2Card({ data: d }: { data: AppData }) {
  const s = d.spo2
  if (!s) return null
  const when = (iso: string) => {
    const x = new Date(iso)
    const day = dayKey(x) === dayKey(d.now) ? 'today' : x.toLocaleDateString([], { weekday: 'short' })
    return `${day} ${x.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase()}`
  }
  const bar = (v: number | null) => (v === null ? { height: 8, kind: 'empty' as const } : { height: height(v), tone: LEVEL_TONE[spo2Level(v)], kind: 'last' as const })
  let bars
  if (d.days === 1) bars = s.hours.map(bar)
  else {
    const byDay = new Map(s.days.map((x) => [x.date, x.min]))
    bars = Array.from({ length: d.days }, (_, i) => bar(byDay.get(dayKey(new Date(d.now.getTime() - (d.days - 1 - i) * DAY))) ?? null))
  }
  return (
    <KitCard slug="body">
      <CardHead icon="waves" label="Blood oxygen (SpO2)" slug="body" info="spo2" />
      <Value text={pct(s.latest.value)} unit={`latest · ${when(s.latest.at)}`} tone={LEVEL_TONE[spo2Level(s.latest.value)]} />
      <Sub>{`average ${pct(s.avg)} · lowest ${pct(s.lowest.value)} (${when(s.lowest.at)}) · ${s.count} readings`}</Sub>
      {s.sleep && <Sub>{`While asleep (${when(s.sleep.start)}): lowest ${pct(s.sleep.min.value)}, average ${pct(s.sleep.avg)}, ${s.sleep.readings} readings`}</Sub>}
      <BarStrip bars={bars} label={d.days === 1 ? 'Blood oxygen, lowest reading in each hour of today' : 'Blood oxygen, lowest reading each day'} />
      <Sub>{d.days === 1 ? 'lowest reading in each hour, today' : 'lowest reading each day'}</Sub>
      <Legend
        items={[
          { label: '95% and up', tone: LEVEL_TONE[0] },
          { label: '90 to 94%', tone: LEVEL_TONE[2] },
          { label: 'under 90%', tone: LEVEL_TONE[3] },
        ]}
      />
      <Source>Readings from your watch, which can be off if it was loose or you were moving. Not a medical measure: if you often see under 90%, or feel unwell, talk to a doctor.</Source>
    </KitCard>
  )
}
