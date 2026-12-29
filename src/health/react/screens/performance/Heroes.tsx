/**
 * The three headline pages of the Vitals place, built the way WHOOP lays out its own: Sleep performance (how much of what you needed you slept),
 * Recovery (how ready the body is, against your own last 30 days) and Strain (how hard the day has been, against what your recovery can take).
 * Each is a ring with one number and a word, a line about what to do with it, and the few things it is made of. The figures come from
 * data/performance.ts; they are estimates worked out on the phone, not scores from a watch.
 */
import { MotionConfig, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useSeen } from '../../../../ui/motion'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET, sleepLabel } from '../../../data/insights'
import { BASELINE_FULL, STRAIN_WORDS, recoveryHint, recoveryWords, recoveryZone, sleepZone, strainTarget, strainZone, type Contributor, type HrvTrend, type RecoveryZone } from '../../../data/performance'
import { fmtMinutes } from '../../../data/metrics'
import { DetailBlock } from '../../kit/detail'
import { InfoButton } from '../../kit/InfoButton'

const EASE = [0.2, 0.8, 0.2, 1] as const
const GREEN = '#2fb47a'
const YELLOW = '#e6a21b'
const RED = '#e5534b'
const ZONE_COLOR: Record<RecoveryZone, string> = { green: GREEN, yellow: YELLOW, red: RED }
const sleepColor = (score: number) => (sleepZone(score) === 'good' ? GREEN : sleepZone(score) === 'fair' ? YELLOW : RED)

/** A ring drawn round a number as it is seen, with a word under it. `value` is how full it is, 0 to 1. */
function Ring({ value, color, big, unit, word, label }: { value: number; color: string; big: string; unit?: string; word: string; label: string }) {
  const [watch, seen] = useSeen(0.3)
  const pct = Math.min(1, Math.max(0, value))
  return (
    <div ref={watch} role="img" aria-label={label} className="relative mx-auto my-6 grid size-56 place-items-center">
      <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 size-full -rotate-90">
        <circle cx="100" cy="100" r="88" fill="none" stroke="var(--surface-2)" strokeWidth="14" />
        <motion.circle
          cx="100"
          cy="100"
          r="88"
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: seen ? Math.max(0.015, pct) : 0 }}
          transition={{ duration: 1.1, ease: EASE }}
        />
      </svg>
      <span className="relative text-center">
        <b className="num block text-[3.5rem] font-medium leading-none tracking-[-0.02em]" style={{ color }}>
          {big}
          {unit && <span className="ml-0.5 text-2xl font-normal text-ink-2">{unit}</span>}
        </b>
        <span className="mt-2 block text-[1.0625rem] font-medium text-ink">{word}</span>
      </span>
    </div>
  )
}

/** One thing a score is made of: its name and what it was, with a bar filled as far as it went. */
function Pillar({ name, text, pct, color }: { name: string; text: string; pct: number; color: string }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[1.0625rem] font-medium leading-snug text-ink">{name}</p>
        <span className="num shrink-0 text-base text-ink-2">{Math.round(pct)}%</span>
      </div>
      <p className="text-[0.9375rem] leading-snug text-ink-2">{text}</p>
      <div aria-hidden="true" className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full" style={{ width: `${Math.max(3, Math.min(100, pct))}%`, background: color }} />
      </div>
    </li>
  )
}

/** A bar that grows right when a reading helps recovery and left when it hurts, from a mark in the middle. */
function Lean({ c }: { c: Contributor }) {
  const good = c.lean >= 0
  const w = Math.min(50, Math.abs(c.lean) * 50)
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[1.0625rem] font-medium leading-snug text-ink">{c.name}</p>
        <span className="text-right text-[0.9375rem] text-ink-2">{good ? (c.lean > 0.25 ? 'Helping' : 'Normal') : c.lean < -0.25 ? 'Holding back' : 'Normal'}</span>
      </div>
      <p className="text-[0.9375rem] leading-snug text-ink-2">{c.text}</p>
      <div aria-hidden="true" className="relative mt-2.5 h-1.5 rounded-full bg-surface-2">
        <span className="absolute inset-y-0 left-1/2 w-px bg-ink-2/50" />
        <span className="absolute inset-y-0 rounded-full" style={{ width: `${w}%`, left: good ? '50%' : `${50 - w}%`, background: good ? GREEN : RED }} />
      </div>
    </li>
  )
}

const Note = ({ children }: { children: ReactNode }) => <p className="mt-4 text-[0.9375rem] leading-snug text-ink-2">{children}</p>

// ---------- sleep ----------

/** Sleep performance for the latest night, then what tonight needs. */
export function SleepHero({ data: d }: { data: AppData }) {
  const s = d.insights?.sleep
  if (!s) return null
  const need = s.need ?? { baseline: SLEEP_TARGET, strainAdd: 0, debt: 0, total: SLEEP_TARGET }
  const color = sleepColor(s.score)
  return (
    <MotionConfig reducedMotion="user">
      <DetailBlock title="Sleep performance" className="mt-4">
        <div className="relative">
          <span className="absolute right-0 top-0"><InfoButton info="sleepScore" /></span>
          <Ring value={s.score / 100} color={color} big={String(s.score)} unit="%" word={sleepLabel(s.score)} label={`Sleep performance ${s.score} percent, ${sleepLabel(s.score)}`} />
        </div>
        <p className="text-center text-[1.0625rem] text-ink">
          {`You slept ${fmtMinutes(s.asleep)} of the ${fmtMinutes(need.total)} you needed.`}
        </p>
        <ul className="mt-7 grid gap-6">
          {s.parts.map((p) => (
            <Pillar key={p.name} name={p.name} text={p.text} pct={(p.points / p.of) * 100} color={color} />
          ))}
        </ul>
        <div className="mt-8 rounded-2xl bg-surface-2 p-4">
          <p className="text-[1.0625rem] font-medium text-ink">{`Tonight you need ${fmtMinutes(need.total)}`}</p>
          <dl className="mt-3 grid gap-2 text-[0.9375rem]">
            <div className="flex justify-between gap-3"><dt className="text-ink-2">Your usual</dt><dd className="num text-ink">{fmtMinutes(need.baseline)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink-2">For yesterday&apos;s effort</dt><dd className="num text-ink">{need.strainAdd ? `+${fmtMinutes(need.strainAdd)}` : 'none'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink-2">To catch up on lost sleep</dt><dd className="num text-ink">{need.debt ? `+${fmtMinutes(need.debt)}` : 'none'}</dd></div>
          </dl>
        </div>
        <Note>An estimate worked out by this app from your sleep record. Sufficiency is half of it, consistency and efficiency a quarter each.</Note>
      </DetailBlock>
    </MotionConfig>
  )
}

// ---------- recovery ----------

/** Seven nights of heart-rate variability against the normal band, so one noisy night is not mistaken for a change. */
function HrvWeek({ t }: { t: HrvTrend }) {
  const lo = Math.min(t.low * 0.75, t.average * 0.95)
  const hi = Math.max(t.high * 1.25, t.average * 1.05)
  const at = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`
  const words = t.position === 'within' ? 'inside it, so nothing has changed' : t.position === 'above' ? 'above it, which usually means you are well rested' : 'below it, which usually means a body under strain'
  return (
    <div className="mt-8 rounded-2xl bg-surface-2 p-4">
      <p className="text-[1.0625rem] font-medium text-ink">Your last 7 nights</p>
      <p className="mt-1 text-[0.9375rem] text-ink-2">{`Heart rate variability averaged ${Math.round(t.average)} ms. Your normal band (the middle of your recent nights) is ${Math.round(t.low)} to ${Math.round(t.high)} ms: ${words}.`}</p>
      <div className="relative mt-4 h-2 rounded-full bg-surface" aria-hidden="true">
        <span className="absolute inset-y-0 rounded-full bg-ink/20" style={{ left: at(t.low), width: `${((t.high - t.low) / (hi - lo)) * 100}%` }} />
        <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" style={{ left: at(t.average) }} />
      </div>
    </div>
  )
}

export function RecoveryHero({ data: d }: { data: AppData }) {
  const r = d.insights?.recovery
  if (!r) {
    return (
      <MotionConfig reducedMotion="user">
        <DetailBlock title="Today’s recovery" className="mt-4">
          <Ring value={0} color={ZONE_COLOR.yellow} big="–" word="Learning you" label="Recovery is still being learned" />
          <p className="text-center text-[1.0625rem] text-ink">Recovery needs about a week of nights with heart-rate variability or a resting heart rate.</p>
          <Note>Wear your watch to bed, and it fills in once Health Connect has those readings.</Note>
        </DetailBlock>
      </MotionConfig>
    )
  }
  const zone = recoveryZone(r.score)
  const color = ZONE_COLOR[zone]
  return (
    <MotionConfig reducedMotion="user">
      <DetailBlock title="Today’s recovery" className="mt-4">
        <div className="relative">
          <span className="absolute right-0 top-0"><InfoButton info="recovery" /></span>
          <Ring value={r.score / 100} color={color} big={String(r.score)} unit="%" word={recoveryWords(zone)} label={`Recovery ${r.score} percent, ${recoveryWords(zone)}`} />
        </div>
        <p className="text-center text-[1.0625rem] text-ink">{recoveryHint(zone)}</p>
        {r.capped && (
          <div role="note" className="mt-5 rounded-2xl bg-surface-2 p-4">
            <p className="text-[1.0625rem] font-medium text-ink">Held down</p>
            <p className="mt-1 text-[0.9375rem] text-ink-2">{r.capped.reason}</p>
          </div>
        )}
        <div className="mx-auto mt-5 flex max-w-xs justify-between text-[0.8125rem] text-ink-2" aria-hidden="true">
          <span style={{ color: RED }}>Red 1–33</span>
          <span style={{ color: YELLOW }}>Yellow 34–66</span>
          <span style={{ color: GREEN }}>Green 67–99</span>
        </div>
        {r.contributors && r.contributors.length > 0 && (
          <ul className="mt-8 grid gap-6">
            {r.contributors.map((c) => <Lean key={c.id} c={c} />)}
          </ul>
        )}
        {r.hrvTrend && <HrvWeek t={r.hrvTrend} />}
        {r.calibrating && (
          <Note>
            {r.contributors
              ? `Still learning what is usual for you: ${r.baselineDays} of ${BASELINE_FULL} days so far. It sharpens as the days add up.`
              : 'A first guess from last night\'s sleep, your resting heart rate and stress. It gets better once there are a few days of heart-rate variability.'}
          </Note>
        )}
        <Note>Heart-rate variability counts most (40%), then resting heart rate and sleep (25% each); breathing counts a little (10%) and only when it rises. A piece that is missing is left out and the rest share its weight. A usual day for you scores about 74. An estimate from Health Connect data, not a medical measure: if you feel worse than the number says, or you have symptoms, go by that and speak to a doctor.</Note>
      </DetailBlock>
    </MotionConfig>
  )
}

// ---------- strain ----------

const STRAIN_COLOR = { light: '#7aa6e8', moderate: '#3b86e8', high: '#e6891b', 'all-out': '#e5534b' } as const

export function StrainHero({ data: d }: { data: AppData }) {
  const st = d.insights?.strain
  if (!st) return null
  const color = STRAIN_COLOR[st.zone]
  const target = d.insights?.recovery ? strainTarget(recoveryZone(d.insights.recovery.score)) : null
  const marker = (v: number) => `${Math.min(100, (v / 21) * 100)}%`
  return (
    <MotionConfig reducedMotion="user">
      <DetailBlock title="Today’s strain" className="mt-4">
        <Ring value={st.strain / 21} color={color} big={st.strain.toFixed(1)} word={STRAIN_WORDS[strainZone(st.strain)]} label={`Strain ${st.strain.toFixed(1)} out of 21, ${STRAIN_WORDS[st.zone]}`} />
        <p className="text-center text-[1.0625rem] text-ink">
          {target ? `Your recovery suits a strain of ${target[0]} to ${target[1]} today.` : 'Strain is the load your body has taken on today, out of 21.'}
        </p>
        <div className="relative mx-auto mt-6 h-2 max-w-sm rounded-full bg-surface-2" aria-hidden="true">
          {target && <span className="absolute inset-y-0 rounded-full opacity-35" style={{ left: marker(target[0]), width: `${((target[1] - target[0]) / 21) * 100}%`, background: color }} />}
          <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: marker(st.strain), background: color }} />
        </div>
        <div className="mx-auto mt-2 flex max-w-sm justify-between text-[0.75rem] text-ink-2" aria-hidden="true">
          <span>0 Light</span><span>10 Moderate</span><span>14 High</span><span>18 All out</span>
        </div>
        <ul className="mt-8 grid gap-4 text-[0.9375rem]">
          <li className="flex justify-between gap-3"><span className="text-ink-2">Measured from</span><span className="text-ink">{st.source === 'heart' ? 'your heart rate through the day' : 'your steps and active calories'}</span></li>
          {st.source === 'heart' && <li className="flex justify-between gap-3"><span className="text-ink-2">Effort measured against</span><span className="num text-ink">{`resting ${Math.round(st.rest)}, highest ${Math.round(st.max)} bpm`}</span></li>}
          {st.source === 'heart' && st.fromWorkouts > 0 && <li className="flex justify-between gap-3"><span className="text-ink-2">From workouts</span><span className="num text-ink">{`${Math.round(st.fromWorkouts * 100)}% of today's load`}</span></li>}
        </ul>
        <Note>Strain climbs more slowly the higher it gets, so 21 is never quite reached. {st.source === 'estimate' ? 'With no heart rate today this is a rough guess from steps and calories. ' : ''}An estimate from Health Connect data, not a medical measure.</Note>
      </DetailBlock>
    </MotionConfig>
  )
}
