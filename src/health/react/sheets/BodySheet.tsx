import { useMemo } from 'react'
import { Button } from '@/components/motion/button/base'
import { DEMO } from '../../core/util'
import { bodySignals } from '../../data/bodySignals'
import { LAYERS } from '../../data/layers'
import { REGION, REGIONS } from '../../data/nutrients'
import { stepGoal } from '../../data/walking'
import { useHealth } from '../HealthProvider'
import { BodyCanvas } from '../body/BodyCanvas'
import { BodyReadings } from '../body/BodyReadings'
import { BodySignals } from '../body/BodySignals'
import { bodyUi, useBodyUi } from '../body/bodyState'
import { signalPaint } from '../body/referenceLooks'
import { HSheet } from '../ui'
import type { SheetViewProps } from './index'

export default function BodySheet({ onClose }: SheetViewProps) {
  const { selected, layer } = useBodyUi()
  const { data, version } = useHealth()
  const signals = useMemo(() => { void version; return bodySignals(data, stepGoal()) }, [data, version])
  const paint = useMemo(() => signalPaint(signals), [signals])
  return (
    <HSheet open onClose={onClose} title="Body" variant="page">
      <div className="ai-scope flex flex-col gap-4">
        <div>
          <h2 className="text-title-2-medium text-text-primary">{selected ? REGION[selected].label : 'Your body, explained'}</h2>
          <p className="mt-2 text-body-regular text-text-secondary">{selected ? REGION[selected].blurb : 'Explore the skeleton and organs, then review the readings your apps actually report.'}</p>
          {DEMO && <p role="status" className="mt-2 text-caption-1-semibold text-text-secondary">Demo data - these signals are illustrative, not your measurements.</p>}
        </div>
        <BodyCanvas looks={paint.looks} pins={paint.pins} selected={selected} onPick={bodyUi.select} className="h-80 rounded-3xl bg-background-secondary-default" unavailableText="The 3D view is not available on this device. Use the body-part buttons and readings below." />
        <p className="text-body-2-regular text-text-secondary">Drag sideways to turn. Highlights show available readings, not organ health.</p>
        {layer === 'overview' && (!selected || signals.some(s => s.region === selected)) && <BodySignals signals={signals} selected={selected} onSelect={bodyUi.select} beforeNavigate={onClose} />}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Body parts">
          <Button variant={selected === null ? 'primary' : 'secondary'} aria-pressed={selected === null} className="min-h-11 text-body-medium" onClick={() => bodyUi.select(null)}>Whole body</Button>
          {REGIONS.map(r => <Button key={r.id} variant={selected === r.id ? 'primary' : 'secondary'} className="min-h-11 text-body-medium" aria-pressed={selected === r.id} onClick={() => bodyUi.select(selected === r.id ? null : r.id)}>{r.id === 'bones' ? 'Skeleton' : r.label}</Button>)}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Reading categories">
          {LAYERS.map(l => <Button key={l.id} variant={layer === l.id ? 'primary' : 'secondary'} aria-pressed={layer === l.id} className="min-h-11 text-body-medium" onClick={() => bodyUi.setLayer(l.id)}>{l.id === 'recovery' ? 'Sleep & vitals' : l.label}</Button>)}
        </div>
        <BodyReadings layer={layer} selected={selected} />
        <footer className="flex flex-col gap-2 border-t border-separator-border pt-4 text-caption-1-regular text-text-tertiary">
          <p>The 3D model is a male reference anatomy model, not a personalised body scan. Readings are not inferred from its shape, age or sex.</p>
          <p>3D anatomy: BodyParts3D, The Database Center for Life Science. <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Packaged by <a className="underline" href="https://github.com/ashemag/human-atlas" target="_blank" rel="noopener noreferrer">human-atlas</a> (MIT), simplified for this app.</p>
          <p>Why this view avoids organ scores: <a className="underline" href="https://www.heart.org/en/health-topics/high-blood-pressure/the-facts-about-high-blood-pressure/all-about-heart-rate-pulse" target="_blank" rel="noopener noreferrer">heart rate context (AHA)</a>, <a className="underline" href="https://www.cdc.gov/sleep/about/index.html" target="_blank" rel="noopener noreferrer">sleep guidance (CDC)</a>, and <a className="underline" href="https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/" target="_blank" rel="noopener noreferrer">fluid needs (NHS)</a>.</p>
        </footer>
      </div>
    </HSheet>
  )
}
