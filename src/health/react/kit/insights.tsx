/**
 * The figures this app works out itself from Health Connect: the sleep score, recovery, the 30-day trends and the heart rate of each
 * workout. Each says in its footnote that it is an estimate and not a score from the watch.
 */
import type { Workout } from '@capgo/capacitor-health'
import { useState } from 'react'
import { dateTime, prettify } from '../../core/util'
import { typicalRange, statusOf } from '../../data/baseline'
import type { Range } from '../../data/baseline'
import type { AppData } from '../../data/health'
import type { InfoKey } from '../../data/info'
import { SLEEP_TARGET, ZONES, recoveryAdvice, recoveryLabel, sleepLabel } from '../../data/insights'
import type { WorkoutDetail } from '../../data/insights'
import { recoveryZone } from '../../data/performance'
import { fmtDistance, fmtMinutes } from '../../data/metrics'
import { STATUS_TEXT, fmtVital } from '../../data/vitals'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { workoutIcon } from '../../ui/icons'
import { HSegmented } from '../ui'
import { hm } from './format'
import { Bullet, CardHead, KitCard, PBar, Source, Sub, Value } from './primitives'
import type { Slug } from './tones'
import { Spark } from './Spark'
import { ZONE_TONE, STATUS_TONE } from './tones'

export interface InsightProps {
  data: AppData
}

/** Rows of "name, detail, bar", shared by the sleep score and the recovery card. */
function Parts({ rows }: { rows: { name: string; text: string; pct: number }[] }) {
  return (
    <ul className="mt-3 grid gap-3.5">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[0.9375rem]">
            <b className="font-semibold text-ink">{r.name}</b>
            <span className="text-right text-ink-2">{r.text}</span>
          </div>
          <PBar pct={r.pct} label={`${r.name}, ${Math.round(r.pct)} out of 100`} />
        </li>
      ))}
    </ul>
  )
}

const toneOfScore = (kind: 'good' | 'mid' | 'low') => STATUS_TONE[kind === 'good' ? 'good' : kind === 'mid' ? 'warn' : 'bad']

// ---------- sleep ----------

/**
 * The sleep score the app works out (time asleep, deep and REM share, time awake, bedtime regularity), with what each part scored and a few
 * plain lines about the week. Nothing when there is no sleep record.
 */
export function SleepInsightCard({ data }: InsightProps) {
  const s = data.insights?.sleep
  if (!s) return null
  const label = sleepLabel(s.score)
  // The score is always for the latest night, whichever night is picked in the detail above it, so the card says which one.
  const latest = data.sleep[0]
  const when = latest ? new Date(latest.end).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) : null
  const lines: string[] = []
  if (s.avg7 !== null) lines.push(`Last 7 nights: average ${hm(s.avg7)}${s.debt7 > 30 ? `, ${hm(s.debt7)} short of the ${SLEEP_TARGET / 60}h target in total` : ', on target'}.`)
  if (s.bedtime) lines.push(`Usual bedtime ${s.bedtime.avg}, varying by about ${Math.round(s.bedtime.spread)} min over ${s.bedtime.nights} nights.`)
  if (s.heart) lines.push(`Heart rate while asleep: lowest ${Math.round(s.heart.min)}, average ${Math.round(s.heart.avg)} bpm${s.heart.belowDay !== null ? `, ${s.heart.belowDay}% below your daytime average` : ''}.`)
  return (
    <KitCard slug="sleep">
      <CardHead icon="moon" label="Sleep score · latest night · estimated" slug="sleep" info="sleepScore" />
      <Value text={label} unit={`${s.score} / 100`} tone={toneOfScore(label === 'Good' ? 'good' : label === 'Fair' ? 'mid' : 'low')} />
      {when && <Sub>{`For the night that ended ${when}. It does not change when you pick another night above.`}</Sub>}
      <Parts rows={s.parts.map((p) => ({ name: p.name, text: p.text, pct: (p.points / p.of) * 100 }))} />
      {lines.map((l) => (
        <Sub key={l}>{l}</Sub>
      ))}
      <Source>Worked out by this app from your sleep record: time asleep, deep and REM share, time awake and bedtime regularity. It is not the sleep score from your watch app.</Source>
    </KitCard>
  )
}

// ---------- recovery ----------

/**
 * Recovery, estimated from last night's sleep, resting heart rate against your usual and stress: the label, a line of advice, and what
 * each part scored. Nothing when there is not enough to work it out.
 */
export function RecoveryDetail({ data }: InsightProps) {
  const r = data.insights?.recovery
  if (!r) return null
  const label = recoveryLabel(r.score)
  return (
    <KitCard slug="today">
      <CardHead icon="battery" label="Recovery · estimated" slug="today" info="recovery" />
      <Value text={label} unit={`${r.score} / 100`} tone={toneOfScore(recoveryZone(r.score) === 'green' ? 'good' : recoveryZone(r.score) === 'yellow' ? 'mid' : 'low')} />
      <Sub>{recoveryAdvice(r.score)}</Sub>
      <Parts rows={r.parts.map((p) => ({ name: p.name, text: p.text, pct: p.score }))} />
      <Source>Combines last night&apos;s sleep, your resting heart rate against your usual, and the stress estimate. A rough guide from this app, not a medical measure.</Source>
    </KitCard>
  )
}

// ---------- 30-day trends ----------

const rangeSub = (last: number, r: Range | null, unit: string, digits = 0) =>
  r ? `${STATUS_TEXT[statusOf(last, r)]}, usual ${fmtVital(r.lo, digits)} to ${fmtVital(r.hi, digits)} ${unit}` : 'Still learning your usual range'

interface TrendProps {
  slug: Slug
  icon: IconName
  title: string
  value: string
  sub: string
  values: (number | null)[]
  label: string
  info?: InfoKey
}

function TrendCard({ slug, icon, title, value, sub, values, label, info }: TrendProps) {
  const [days, setDays] = useState<'7' | '14' | '30'>('30')
  const band = typicalRange(values)
  const n = Number(days)
  return (
    <KitCard slug={slug}>
      <CardHead icon={icon} label={title} slug={slug} info={info} />
      <Value text={value} />
      <Sub>{sub}</Sub>
      <Spark values={values.slice(-n)} label={`${label}, last ${n} days`} band={band} />
      <div className="mt-3">
        <HSegmented
          label={`${title}, days shown`}
          options={[['7', '7 days'], ['14', '14 days'], ['30', '30 days']]}
          value={days}
          onChange={setDays}
        />
      </div>
      {band && <Source>The shaded band is your usual range.</Source>}
    </KitCard>
  )
}

const lastOf = (a: (number | null)[]) => {
  const v = a.filter((x): x is number => x !== null)
  return v.length ? v[v.length - 1] : null
}

/**
 * The 30-day trend cards that have something to say: resting heart rate, heart rate variability, breathing rate, sleep and weight. Each
 * has a line with the person's usual range as a band, and a 7 / 14 / 30 day switch. Renders nothing for a trend without readings.
 */
export function TrendCards({ data }: InsightProps) {
  const t = data.insights?.trends
  if (!t) return null
  const hrv = lastOf(t.hrv)
  const br = lastOf(t.breathing)
  const sleeps = t.sleep.filter((v): v is number => v !== null)
  const kg = t.weight.filter((v): v is number => v !== null)
  const diff = t.restingLatest !== null && t.restingBaseline !== null ? Math.round(t.restingLatest - t.restingBaseline) : null
  const change = kg.length > 1 ? kg[kg.length - 1] - kg[0] : null
  return (
    <>
      {t.restingLatest !== null && (
        <TrendCard
          slug="heart"
          icon="heart"
          title="Resting heart rate"
          value={`${Math.round(t.restingLatest)} bpm`}
          sub={diff === null ? 'Not enough earlier days to compare yet' : `${diff === 0 ? 'Same as' : `${Math.abs(diff)} bpm ${diff > 0 ? 'above' : 'below'}`} your usual ${Math.round(t.restingBaseline!)} bpm`}
          values={t.resting}
          label="Resting heart rate"
          info="resting"
        />
      )}
      {hrv !== null && (
        <TrendCard slug="heart" icon="trend" title="Heart rate variability" value={`${Math.round(hrv)} ms`} sub={rangeSub(hrv, typicalRange(t.hrv), 'ms')} values={t.hrv} label="Heart rate variability" info="hrv" />
      )}
      {br !== null && (
        <TrendCard slug="sleep" icon="wind" title="Breathing rate" value={`${fmtVital(br, 1)} /min`} sub={rangeSub(br, typicalRange(t.breathing), '/min', 1)} values={t.breathing} label="Breathing rate" info="breathing" />
      )}
      {sleeps.length > 0 && (
        <TrendCard
          slug="sleep"
          icon="moon"
          title="Sleep"
          value={`${hm(sleeps.reduce((a, b) => a + b, 0) / sleeps.length)} a night`}
          sub={`average over ${sleeps.length} nights with data`}
          values={t.sleep}
          label="Time asleep each night"
        />
      )}
      {kg.length > 0 && (
        <TrendCard
          slug="body"
          icon="scale"
          title="Weight"
          value={`${Math.round(kg[kg.length - 1] * 10) / 10} kg`}
          sub={change === null ? 'One reading in the last 30 days' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(Math.round(change * 10) / 10)} kg since the first reading`}
          values={t.weight}
          label="Weight"
        />
      )}
    </>
  )
}

// ---------- workouts ----------

function ZoneBar({ zoneMinutes }: { zoneMinutes: number[] }) {
  const total = zoneMinutes.reduce((a, b) => a + b, 0) || 1
  return (
    <div>
      <div aria-hidden="true" className="flex h-3.5 gap-0.5 overflow-hidden rounded-full">
        {zoneMinutes.map((m, i) => (m <= 0 ? null : <i key={i} className="block min-w-[3px]" style={{ flex: `${m / total} 1 0`, background: ZONE_TONE[i] }} />))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-sm text-ink-2">
        {zoneMinutes.map((m, i) =>
          m >= 0.5 ? (
            <li key={i}>
              <Bullet tone={ZONE_TONE[i]} />
              {ZONES[i]} {Math.round(m)} min
            </li>
          ) : null,
        )}
      </ul>
    </div>
  )
}

export function WorkoutRow({ w, det }: { w: Workout; det: WorkoutDetail | undefined }) {
  const bits = [w.totalDistance ? fmtDistance(w.totalDistance) : '', w.totalEnergyBurned ? `${Math.round(w.totalEnergyBurned)} kcal` : '', det ? `avg ${Math.round(det.avg)} bpm` : '', w.sourceName ?? ''].filter(Boolean)
  const head = (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="flex text-[var(--h-activity)]">
        <HealthIcon name={workoutIcon(w.workoutType)} size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <b className="block font-semibold text-ink">{prettify(w.workoutType)}</b>
        <small className="block text-sm text-ink-2">{[dateTime(w.startDate), ...bits].join(' · ')}</small>
      </div>
      <span className="font-semibold tabular-nums text-ink">{fmtMinutes(w.duration / 60)}</span>
    </div>
  )
  if (!det) return <li className="border-b border-line py-3 last:border-b-0">{head}</li>
  return (
    <li className="border-b border-line last:border-b-0">
      <details>
        <summary className="min-h-11 cursor-pointer list-none py-3 [&::-webkit-details-marker]:hidden">{head}</summary>
        <div className="grid gap-2.5 pb-3.5 pl-9">
          <div className="flex gap-6">
            <div>
              <b className="block text-xl font-bold tabular-nums text-ink">{Math.round(det.avg)}</b>
              <span className="text-xs font-semibold text-muted">avg bpm</span>
            </div>
            <div>
              <b className="block text-xl font-bold tabular-nums text-ink">{Math.round(det.max)}</b>
              <span className="text-xs font-semibold text-muted">max bpm</span>
            </div>
          </div>
          <ZoneBar zoneMinutes={det.zoneMinutes} />
          <Source>Zones are shares of an estimated maximum of {Math.round(det.maxHr)} bpm.</Source>
        </div>
      </details>
    </li>
  )
}

/**
 * Workouts for the range: a summary card (how many, how long, calories and the heart-rate zones across them) and the list, each workout
 * opening to its heart rate and zones. Nothing when there are no workouts.
 */
export function WorkoutSection({ data }: InsightProps) {
  const d = data
  if (!d.workouts.length) return null
  const details = d.insights?.workouts ?? new Map<string, WorkoutDetail>()
  const mins = d.workouts.reduce((a, w) => a + w.duration / 60, 0)
  const kcal = d.workouts.reduce((a, w) => a + (w.totalEnergyBurned ?? 0), 0)
  const zones = [0, 0, 0, 0, 0]
  for (const det of details.values()) det.zoneMinutes.forEach((m, i) => { zones[i] += m })
  const count = d.workouts.length
  return (
    <>
      <KitCard slug="workout">
        <CardHead icon="dumbbell" label={d.days === 1 ? 'Workouts today' : `Workouts, last ${d.days} days`} slug="workout" />
        <Value text={`${count} ${count === 1 ? 'workout' : 'workouts'}`} unit={fmtMinutes(mins)} />
        <Sub>{kcal > 0 ? `${Math.round(kcal)} kcal burned in workouts` : 'Time spent in workouts'}</Sub>
        {zones.some((z) => z > 0) && (
          <div className="mt-3">
            <ZoneBar zoneMinutes={zones} />
            <Sub>{`Heart-rate zones across ${details.size} ${details.size === 1 ? 'workout' : 'workouts'}, ${Math.round(zones.reduce((a, b) => a + b, 0))} min with heart rate.`}</Sub>
          </div>
        )}
      </KitCard>
      <ul aria-label="Workouts" className="col-span-2 rounded-3xl bg-surface px-4 shadow-[0_0_0_1px_var(--ring)]">
        {d.workouts.slice(0, 20).map((w) => (
          <WorkoutRow key={`${w.startDate}-${w.workoutType}`} w={w} det={details.get(w.startDate)} />
        ))}
      </ul>
      {details.size > 0 && <Sub className="col-span-2">Tap a workout for heart rate and zones.</Sub>}
    </>
  )
}

