/**
 * Weight, on its own screen: the latest reading, the goal, the line over time, a place to log or fix a day, and the latest readings.
 * Opened with `openSheet('weight')` from the Weight row on Home.
 */
import { useHealth } from '../HealthProvider'
import { WeightPanel } from '../screens/home/WeightPanel'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

export default function WeightSheet({ onClose }: SheetViewProps) {
  const { data } = useHealth()
  return (
    <HSheet open onClose={onClose} title="Weight" variant="page">
      <WeightPanel data={data} />
    </HSheet>
  )
}
