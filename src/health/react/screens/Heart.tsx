/**
 * Heart: the hero (resting heart rate, HRV, blood oxygen, stress), the health monitor, then the details: the stress estimate, blood
 * oxygen, and a tile for each heart reading. With nothing to show it says whether Health Connect was not allowed or has no data.
 */
import { METRICS } from '../../data/metrics'
import { AccessNote, HealthMonitorCard, MetricCard, Note, Section, SectionHero, Spo2Card, StressCard } from '../kit'
import { useHealth } from '../HealthProvider'
import { ScreenFrame, Stack } from './sections/ScreenFrame'
import { HeartDetail } from './vitals/HeartDetail'

const metricById = new Map(METRICS.map((m) => [m.id, m]))
const HEART = METRICS.filter((m) => m.group === 'Heart & stress')

export default function HeartScreen() {
  const { data: d } = useHealth()
  if (!d) return null
  const rs = d.withData.filter((r) => r.group === 'Heart & stress')

  if (!rs.length) {
    const missing = HEART.filter((m) => d.denied.includes(m.label))
    return (
      <ScreenFrame>
        <div className="mt-4">
          <AccessNote
            message={
              missing.length
                ? `Health Connect has not been told this app may read: ${missing.map((m) => m.label).join(', ')}.`
                : 'Allowed, but no heart data in this range. Make sure your watch app is writing heart rate to Health Connect, or try 7 or 30 days.'
            }
          />
        </div>
      </ScreenFrame>
    )
  }

  return (
    <ScreenFrame>
      <Stack>
        <SectionHero kind="heart" data={d} />
        <HealthMonitorCard data={d} />
      </Stack>
      <HeartDetail data={d} />
      <Section slug="heart" title="Details">
        <StressCard data={d} />
        <Spo2Card data={d} />
        {/* The blood oxygen detail card replaces the plain tile. */}
        {rs
          .filter((r) => !(d.spo2 && r.id === 'oxygenSaturation'))
          .map((r) => (
            <MetricCard key={r.id} result={r} metric={metricById.get(r.id)!} days={d.days} now={d.now} />
          ))}
        <Note className="col-span-2">
          The stress score in Samsung Health, Fitbit or Garmin is kept inside their own app: Health Connect has no stress type, so no other app can read it. The estimate above is worked out here from your heart rate.
        </Note>
      </Section>
    </ScreenFrame>
  )
}
