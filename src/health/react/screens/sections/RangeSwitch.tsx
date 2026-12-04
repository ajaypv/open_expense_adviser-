/**
 * The time range of the details below: today, 7 days or 30 days. The old app put it under the section pill on Heart, Sleep and Activity
 * (not on Home or More). Choosing one reads the data again (`useHealth().setDays`).
 */
import { useHealth } from '../../HealthProvider'
import { HSegmented } from '../../ui'

const RANGES: [string, string][] = [
  ['1', 'Today'],
  ['7', '7 days'],
  ['30', '30 days'],
]

export function RangeSwitch() {
  const { days, setDays } = useHealth()
  return (
    <div className="pb-1">
      <HSegmented label="Time range" options={RANGES} value={String(days)} onChange={(v) => setDays(Number(v))} />
    </div>
  )
}
