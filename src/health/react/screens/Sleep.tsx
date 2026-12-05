/**
 * Sleep: the hero (last night against the target, and the last nights), tonight's sleep need, what affects sleep, then last night in
 * detail: the stages, the score, and the earlier nights. With no sleep it says what to do.
 */
import { fmtMinutes } from '../../data/metrics'
import { AccessNote, ImpactsCard, Note, Section, SectionHero, SleepInsightCard, SleepList, SleepNeedCard, Sub } from '../kit'
import { useHealth } from '../HealthProvider'
import { ScreenFrame, Stack } from './sections/ScreenFrame'
import { NightDetail } from './sleep/NightDetail'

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
      </ScreenFrame>
    )
  }

  const avg = d.sleep.reduce((a, s) => a + s.asleepMinutes, 0) / d.sleep.length
  return (
    <ScreenFrame>
      <Stack>
        <SectionHero kind="sleep" data={d} />
        <SleepNeedCard data={d} />
        <ImpactsCard data={d} />
      </Stack>
      <Section slug="sleep" title="Last night in detail">
        <div className="col-span-2">
          <NightDetail sessions={d.sleep} />
        </div>
        <SleepInsightCard data={d} />
        {d.sleep.length > 1 && (
          <>
            <Sub className="col-span-2">{`Average ${fmtMinutes(avg)} over ${d.sleep.length} sessions`}</Sub>
            <div className="col-span-2">
              <SleepList sessions={d.sleep} />
            </div>
          </>
        )}
      </Section>
    </ScreenFrame>
  )
}
