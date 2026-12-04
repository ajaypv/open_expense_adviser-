import { useState, type ReactNode } from 'react'
import type { HealthDataType } from '@capgo/capacitor-health'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { rangeFrom } from '../../../core/store'
import { DAY, dateTime, startOfDay, time } from '../../../core/util'
import * as Food from '../../../data/food'
import type { AppData } from '../../../data/health'
import { METRICS, fmtMinutes } from '../../../data/metrics'
import * as Places from '../../../data/places'
import * as R from '../../../data/records'
import { HealthIcon } from '../../../ui/HealthIcon'
import { CardHead, KitCard, LastSleepCard, MetricCard, NutritionRings, RecoveryDetail, Section, StressCard, Sub, TrendCards, Value } from '../../kit'
import { useHealth } from '../../HealthProvider'
import { useHealthUi } from '../../HealthUi'
import { HButton, HSegmented } from '../../ui'

const metricById = new Map(METRICS.map((m) => [m.id, m]))
const HIGHLIGHTS: HealthDataType[] = ['heartRate', 'restingHeartRate', 'heartRateVariability', 'oxygenSaturation']
const r0 = (n: number) => Math.round(n).toLocaleString()

const RANGES: [string, string][] = [
  ['1', 'Today'],
  ['7', '7 days'],
  ['30', '30 days'],
]

/** The time range for the details below, copying the data for an AI, and when it was last read: moved here from the header so Home stays quiet. */
function HomeTools() {
  const { days, setDays, message } = useHealth()
  const { openSheet } = useHealthUi()
  return (
    <div className="mt-3 grid gap-3">
      <HSegmented label="Time range for the details below" options={RANGES} value={String(days)} onChange={(v) => setDays(Number(v))} />
      <div>
        <HButton tone="soft" onClick={() => openSheet('copy')}>
          Copy my data for AI
        </HButton>
      </div>
      {message && <p className="text-sm text-ink-2">{message}</p>}
    </div>
  )
}

/** The next medicine dose, with Taken and Skip. Nothing when there is no active medicine. */
function DoseStrip({ now }: { now: number }) {
  if (!R.activeMedications().length) return null
  const today = R.dosesOn(new Date(now))
  const answered = today.filter((d) => R.intakeFor(d.med.id, d.at)).length
  const next = R.nextDose(now)
  if (!next) {
    return (
      <KitCard slug="today">
        <CardHead icon="pulse" label="Medicines" slug="today" />
        <Value text={today.length ? 'All done for today' : 'No doses today'} unit="" />
        <Sub>{today.length ? `${answered} of ${today.length} doses recorded` : 'Add a reminder time to a medicine to see doses here.'}</Sub>
      </KitCard>
    )
  }
  const overdue = next.at < now - 5 * 60_000
  const answer = (status: 'taken' | 'skipped') => {
    haptics.tap()
    R.logIntake(next.med.id, next.at, status)
    requestRefresh()
  }
  return (
    <KitCard slug="today">
      <CardHead icon="pulse" label="Medicines" slug="today" />
      <Value text={next.med.name} unit={next.med.dose} />
      <Sub>{`${overdue ? 'Was due' : 'Next'} at ${time(new Date(next.at).toISOString())}${next.at - now > DAY / 2 ? ` (${dateTime(new Date(next.at).toISOString())})` : ''}${today.length ? ` · ${answered} of ${today.length} today` : ''}`}</Sub>
      <div className="mt-3 flex gap-2">
        <HButton onClick={() => answer('taken')}>Taken</HButton>
        <HButton tone="soft" onClick={() => answer('skipped')}>
          Skip
        </HButton>
      </div>
    </KitCard>
  )
}

/** Where you are right now, from the places the phone has worked out. Nothing when place tracking is off. */
function PlacesMini({ now }: { now: number }) {
  const { openSheet } = useHealthUi()
  if (!Places.state.enabled) return null
  const rows = Places.totals(rangeFrom(now), now)
  const labels = Places.labelRows(rows)
  const here = Places.now(now)
  return (
    <KitCard slug="body" onOpen={() => openSheet('places')} openLabel="Places">
      <CardHead icon="pin" label="Right now" slug="body" />
      {here ? (
        <>
          <Value text={here.row ? (labels.get(here.row.key) ?? 'New place') : 'New place'} unit="" />
          <Sub>{`since ${time(new Date(here.since).toISOString())} · ${fmtMinutes((now - here.since) / 60_000)}`}</Sub>
        </>
      ) : (
        <>
          <Value text="On the move" unit="" />
          <Sub>A place counts once you stay 5 minutes</Sub>
        </>
      )}
    </KitCard>
  )
}

/** Today's calories as a small card, only when something was logged today. */
function FoodMini({ now }: { now: number }) {
  const { openSheet } = useHealthUi()
  const list = Food.inRange(startOfDay(new Date(now)).getTime(), now)
  if (!list.length) return null
  const t = Food.totalsOf(list)
  return (
    <KitCard slug="food" onOpen={() => openSheet('food')} openLabel="Food log">
      <CardHead icon="food" label="Calories logged today" slug="food" />
      <Value text={`${r0(t.kcal)} kcal`} unit="" />
      <Sub>{`Protein ${r0(t.protein)} g · Carbs ${r0(t.carbs)} g · Fat ${r0(t.fat)} g`}</Sub>
    </KitCard>
  )
}

/** Mirrors `TrendCards`: there is something to draw when one of these has a reading. */
function hasTrends(d: AppData): boolean {
  const t = d.insights?.trends
  if (!t) return false
  const some = (a: (number | null)[]) => a.some((v) => v !== null)
  return t.restingLatest !== null || some(t.hrv) || some(t.breathing) || some(t.sleep) || some(t.weight)
}

/** Mirrors the cards below: the Highlights heading is only drawn when one of them has something to show. */
function hasHighlights(d: AppData, now: number): boolean {
  return (
    R.activeMedications().length > 0 ||
    d.sleep.length > 0 ||
    !!d.insights?.recovery ||
    !!d.stress ||
    HIGHLIGHTS.some((id) => d.byId.has(id)) ||
    Places.state.enabled ||
    Food.inRange(startOfDay(new Date(now)).getTime(), now).length > 0
  )
}

let moreOpen = false

/** Everything else on Home, folded away until asked for: the tools, nutrition, the highlights and the 30-day trends. */
export function MoreDetails({ data }: { data: AppData }) {
  const [open, setOpen] = useState(moreOpen)
  const now = data.now.getTime()
  const cards: ReactNode[] = [
    <DoseStrip key="dose" now={now} />,
    data.sleep[0] ? <LastSleepCard key="sleep" sessions={data.sleep} compact go="sleep" goLabel="Sleep details" /> : null,
    <RecoveryDetail key="rec" data={data} />,
    <StressCard key="stress" data={data} compact go="heart" goLabel="Estimated body stress, open Heart" />,
    ...HIGHLIGHTS.map((id) => {
      const r = data.byId.get(id)
      const m = metricById.get(id)
      return r && m ? <MetricCard key={id} result={r} metric={m} days={data.days} now={data.now} go="heart" goLabel={`${r.label}, open Heart`} /> : null
    }),
    <PlacesMini key="places" now={now} />,
    <FoodMini key="food" now={now} />,
  ]
  return (
    <details
      open={open}
      onToggle={(e) => {
        moreOpen = e.currentTarget.open
        setOpen(moreOpen)
      }}
      className="mt-6 rounded-3xl bg-surface-2 p-1 [&[open]>summary_svg]:rotate-90"
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between rounded-full px-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <span>More details</span>
        <span aria-hidden="true" className="flex text-ink-2">
          <HealthIcon name="chevron" size={20} className="transition-transform motion-reduce:transition-none" />
        </span>
      </summary>
      {open && (
        <div className="px-3 pb-3">
          <HomeTools />
          <div className="mt-4">
            <NutritionRings />
          </div>
          {hasHighlights(data, now) && (
            <Section title="Highlights" slug="today">
              {cards}
            </Section>
          )}
          {hasTrends(data) && (
            <Section title="30-day trends" slug="today">
              <TrendCards data={data} />
            </Section>
          )}
        </div>
      )}
    </details>
  )
}
