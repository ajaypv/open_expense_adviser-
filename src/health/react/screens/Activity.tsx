/**
 * Activity: the hero (steps against the goal, distance, calories, workouts today, the week), walking, a group of tiles each for Activity,
 * Body and Nutrition readings, and the workouts. With nothing at all it says so.
 */
import { METRICS } from '../../data/metrics'
import { currentWalking } from '../../data/walking'
import { AccessNote, GROUP_SLUG, MetricCard, Note, Section, SectionHero, WalkingCard, WorkoutSection } from '../kit'
import { useHealth } from '../HealthProvider'
import { GROUPS_HERE, activityDenied } from './sections/activityGroups'
import { ScreenFrame, Stack } from './sections/ScreenFrame'
import { ActivityDetail } from './vitals/ActivityDetail'
import { MonthCubes } from './vitals/MonthCubes'

const metricById = new Map(METRICS.map((m) => [m.id, m]))

export default function ActivityScreen() {
  // Walking is read together with `data`, so a new `data` is also the moment to look at it again.
  const { data: d } = useHealth()
  if (!d) return null

  const w = currentWalking()
  const walking = !!w && (w.days.some((x) => x.steps !== null) || w.hourly.some((v) => v))
  const groups = GROUPS_HERE.map((g) => ({ g, rs: d.withData.filter((r) => r.group === g) })).filter((x) => x.rs.length)
  const hasHero = d.byId.get('steps')?.today != null

  if (!hasHero && !walking && !groups.length && !d.workouts.length) {
    const denied = activityDenied(d.denied)
    return (
      <ScreenFrame>
        <div className="mt-4">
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
      <Stack>
        <SectionHero kind="activity" data={d} />
      </Stack>
      <ActivityDetail data={d} />
      {(hasHero || walking) && (
        <Section slug="activity" title="This month">
          <MonthCubes data={d} />
        </Section>
      )}
      {walking && (
        <Section slug="activity" title="Walking">
          <WalkingCard />
        </Section>
      )}
      {groups.map(({ g, rs }) => (
        <Section key={g} slug={GROUP_SLUG[g]} title={g}>
          {rs.map((r) => (
            <MetricCard key={r.id} result={r} metric={metricById.get(r.id)!} days={d.days} now={d.now} />
          ))}
        </Section>
      ))}
      {d.workouts.length > 0 && (
        <Section slug="workout" title="Workouts">
          <WorkoutSection data={d} />
        </Section>
      )}
    </ScreenFrame>
  )
}
