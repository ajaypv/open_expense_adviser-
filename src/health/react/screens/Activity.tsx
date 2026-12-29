/**
 * Activity, in the layout of the Sleep page: today's steps as an arc round the number, then plain blocks (today, this week, this month,
 * readings, workouts, body scans). The cards that used to be here (the hero with three small rings and a chart, the walking card with its
 * own range tabs, a tile for each reading and the workout summary card) said the same things several times, and are gone. With nothing at
 * all it says so, and keeps the way into the live walk and the body scans.
 */
import { FootprintsIcon, ScaleIcon } from 'lucide-react'
import { currentWalking } from '../../data/walking'
import { AccessNote, Note } from '../kit'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { HButton, HCard } from '../ui'
import { GROUPS_HERE, activityDenied } from './sections/activityGroups'
import { ScreenFrame } from './sections/ScreenFrame'
import { StrainHero } from './performance/Heroes'
import { ActivityDetail } from './vitals/ActivityDetail'
import { ExercisePillars } from './vitals/ExercisePillars'

/** The way into the live walk: a figure that walks as the steps come in. Always there, even before any steps are recorded. */
function LiveWalkEntry() {
  const { openSheet } = useHealthUi()
  return (
    <HCard onClick={() => openSheet('walk')} label="Live walk. Watch your steps count as you walk.">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-ink">
          <FootprintsIcon className="size-5" />
        </span>
        <span className="min-w-0">
          <b className="block font-semibold text-ink">Live walk</b>
          <span className="text-sm text-ink-2">Watch your steps count as you walk, from your phone or your watch.</span>
        </span>
      </div>
    </HCard>
  )
}

/** The way into body composition: the scans a smart scale gives (body fat, muscle, water, BMR and more), kept by date. */
function BodyScanEntry() {
  const { openSheet } = useHealthUi()
  return (
    <HCard onClick={() => openSheet('scan')} label="Body composition. Keep the scans from your smart scale.">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-ink">
          <ScaleIcon className="size-5" />
        </span>
        <span className="min-w-0">
          <b className="block font-semibold text-ink">Body composition</b>
          <span className="text-sm text-ink-2">Keep your smart scale scans: body fat, muscle, water, BMR and more. Add one from a screenshot.</span>
        </span>
      </div>
    </HCard>
  )
}

function FitnessEntry() {
  const { openSheet } = useHealthUi()
  return <HButton tone="soft" onClick={() => openSheet('fitness')}>Home fitness tests</HButton>
}

export default function ActivityScreen() {
  // Walking is read together with `data`, so a new `data` is also the moment to look at it again.
  const { data: d } = useHealth()
  if (!d) return null

  const w = currentWalking()
  const walking = !!w && (w.days.some((x) => x.steps !== null) || w.hourly.some((v) => v))
  const hasReadings = d.withData.some((r) => (GROUPS_HERE as readonly string[]).includes(r.group))
  const hasHero = d.byId.get('steps')?.today != null

  if (!hasHero && !walking && !hasReadings && !d.workouts.length) {
    const denied = activityDenied(d.denied)
    return (
      <ScreenFrame>
        <div className="mt-4 grid gap-4">
          <LiveWalkEntry />
          <BodyScanEntry />
          <ExercisePillars now={d.now} workoutsAllowed={!d.denied.includes('Workouts')} heartAllowed={!d.denied.includes('Heart rate')} />
          <FitnessEntry />
          {denied.length ? (
            <AccessNote message={`Health Connect has not been told this app may read: ${denied.join(', ')}.`} />
          ) : (
            <Note>No activity data in this range yet.</Note>
          )}
        </div>
      </ScreenFrame>
    )
  }

  return (
    <ScreenFrame>
      <StrainHero data={d} />
      <ActivityDetail data={d} />
    </ScreenFrame>
  )
}
