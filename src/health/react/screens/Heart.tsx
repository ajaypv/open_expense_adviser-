/**
 * Heart, in the layout of the Sleep page: the resting rate in a soft ring that breathes at that rate, then plain blocks (today, readings,
 * stress). The cards that used to be here (the hero with three small rings, the health monitor, the stress and blood oxygen cards and a tile
 * for each reading) said the same things several times over, and are gone. With nothing to show it says whether Health Connect was not
 * allowed or has no data.
 */
import { METRICS } from '../../data/metrics'
import { AccessNote } from '../kit'
import { useHealth } from '../HealthProvider'
import { ScreenFrame } from './sections/ScreenFrame'
import { RecoveryHero } from './performance/Heroes'
import { HeartDetail } from './vitals/HeartDetail'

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
                : 'Allowed, but no heart data in this range. Make sure your watch app is writing heart rate to Health Connect, then refresh.'
            }
          />
        </div>
      </ScreenFrame>
    )
  }

  return (
    <ScreenFrame>
      <RecoveryHero data={d} />
      <HeartDetail data={d} />
    </ScreenFrame>
  )
}
