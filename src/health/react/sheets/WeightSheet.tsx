/**
 * Weight page sheet: opens in full-page mode by default (`WeightFullView`), matching the reference design.
 * Pass `{ full: false }` for compact quick logging (`WeightPanel view="quick"`).
 */
import { useState } from 'react'
import { useHealth } from '../HealthProvider'
import { ExpandableSheet } from '../kit/ExpandableSheet'
import { WeightFullView } from '../screens/home/WeightFullView'
import { WeightPanel } from '../screens/home/WeightPanel'
import type { SheetViewProps } from './index'

export default function WeightSheet({ onClose, props }: SheetViewProps) {
  const { data } = useHealth()
  const [expanded, setExpanded] = useState(props.full !== false)
  if (expanded) {
    return (
      <ExpandableSheet title="Weight" expanded onExpandedChange={setExpanded} onClose={onClose}>
        <WeightFullView data={data} onClose={onClose} />
      </ExpandableSheet>
    )
  }
  return (
    <ExpandableSheet title="Weight" expanded={false} onExpandedChange={setExpanded} onClose={onClose}>
      <WeightPanel data={data} view="quick" />
    </ExpandableSheet>
  )
}
