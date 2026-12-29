/**
 * Sleep: last night in detail (the night on a clock face, the duration, the schedule, the stages and the heart rate), then the sleep score
 * in the same flat layout. A row of chips on the night picks an earlier one, so there is no separate list of nights. With no sleep it says
 * what to do.
 */
import { AccessNote, Note, Section } from '../kit'
import { useHealth } from '../HealthProvider'
import { ScreenFrame } from './sections/ScreenFrame'
import { NightDetail } from './sleep/NightDetail'
import { EveningCard } from '../kit/EveningCard'
import { SleepHero } from './performance/Heroes'

export default function SleepScreen() {
  const { data: d } = useHealth()
  if (!d) return null

  if (!d.sleep.length) {
    return (
      <ScreenFrame>
        <div className="mt-4">
          {d.denied.includes('Sleep') ? (
            <AccessNote message="Health Connect has not been told this app may read: Sleep." />
          ) : (
            <Note>No sleep data yet. Make sure your watch or sleep app writes sleep sessions to Health Connect, then refresh.</Note>
          )}
        </div>
        <EveningCard data={d} />
      </ScreenFrame>
    )
  }

  return (
    <ScreenFrame>
      <Section slug="sleep" title="Last night in detail">
        <div className="col-span-2">
          <SleepHero data={d} />
        </div>
        <EveningCard data={d} />
        <div className="col-span-2">
          <NightDetail sessions={d.sleep} />
        </div>
      </Section>
    </ScreenFrame>
  )
}
