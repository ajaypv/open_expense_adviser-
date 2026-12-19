/**
 * Quick weight logging in a bottom sheet; expand in place for goals, trends and history.
 */
import { useState } from 'react'
import { useHealth } from '../HealthProvider'
import { ExpandableSheet } from '../kit/ExpandableSheet'
import { WeightPanel } from '../screens/home/WeightPanel'
import type { SheetViewProps } from './index'

export default function WeightSheet({ onClose }: SheetViewProps) {
  const { data } = useHealth()
  const [expanded, setExpanded] = useState(false)
  return (
    <ExpandableSheet title="Weight" expanded={expanded} onExpandedChange={setExpanded} onClose={onClose}>
      <WeightPanel data={data} view={expanded ? 'full' : 'quick'} />
    </ExpandableSheet>
  )
}
