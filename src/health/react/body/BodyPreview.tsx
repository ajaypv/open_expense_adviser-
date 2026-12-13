import { useMemo, useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { DEMO } from '../../core/util'
import { bodySignals } from '../../data/bodySignals'
import type { RegionId } from '../../data/nutrients'
import { stepGoal } from '../../data/walking'
import { useHealth } from '../HealthProvider'
import { BodyCanvas } from './BodyCanvas'
import { BodyReadings } from './BodyReadings'
import { BodySignals } from './BodySignals'
import { bodyDock, useBodyDock } from './bodyDock'
import { bodyUi } from './bodyState'
import { signalPaint } from './referenceLooks'

export function BodyPreview({ onOpen }: { onOpen: () => void }) {
  const open = useBodyDock()
  return open ? <BodyDashboard onOpen={onOpen} /> : null
}

function BodyDashboard({ onOpen }: { onOpen: () => void }) {
  const { data, version } = useHealth()
  const [selected, setSelected] = useState<RegionId | null>(null)
  const [details, setDetails] = useState(false)
  const signals = useMemo(() => { void version; return bodySignals(data, stepGoal()) }, [data, version])
  const paint = useMemo(() => signalPaint(signals), [signals])
  const activeRegion = signals.some(s => s.region === selected) ? selected : null
  const focused = activeRegion ?? signals[0]?.region ?? null
  const explore = (region: RegionId | null) => {
    bodyUi.setLayer('overview')
    bodyUi.select(region)
    onOpen()
  }
  const pick = (region: RegionId | null) => {
    if (!region) { setSelected(null); return }
    if (signals.some(s => s.region === region)) setSelected(region)
    else explore(region)
  }
  return (
    <section aria-label="Your body" className="ai-scope mt-4 rounded-3xl border border-border-button-default bg-background-secondary-default p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-title-2-medium text-text-primary">Your body today</h2>
          <p className="mt-1 text-body-2-regular text-text-secondary">{signals.length ? 'Tap a reading to see what changed and what you can do.' : 'Connect your data to bring this view to life.'}</p>
        </div>
        <Button variant="secondary" className="min-h-11 text-body-medium" aria-label="Minimise the body preview" onClick={() => bodyDock.setOpen(false)}>Minimise</Button>
      </header>
      {DEMO && <p role="status" className="mt-3 text-caption-1-semibold text-text-secondary">Demo data - these signals are illustrative, not your measurements.</p>}
      <div className="my-4">
        <BodyCanvas looks={paint.looks} pins={paint.pins} selected={activeRegion} onPick={pick} className="h-64 rounded-3xl bg-background-primary-default sm:h-80" />
        <p className="mt-2 text-caption-1-regular text-text-tertiary">Highlights show available readings, not organ health. The body is a reference model, not a scan of you.</p>
      </div>
      <BodySignals signals={signals} selected={focused} onSelect={setSelected} />
      {!signals.length && <p className="mb-3 text-body-regular text-text-secondary">No usable activity, sleep or vital readings yet. Allow access, sync your source app, then refresh. Nothing is estimated to fill the gaps.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {activeRegion && <Button variant="secondary" className="min-h-11 text-body-medium" onClick={() => setSelected(null)}>Show whole body</Button>}
        <Button variant="secondary" className="min-h-11 text-body-medium" aria-label="Open the body full size" onClick={() => explore(focused)}>Explore body and readings</Button>
        <Button variant="secondary" className="min-h-11 text-body-medium" onClick={() => explore('bones')}>Explore skeleton</Button>
        {signals.length > 0 && <Button variant="secondary" className="min-h-11 text-body-medium" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? 'Hide all readings & logs' : 'All readings & logs'}</Button>}
      </div>
      {(details || !signals.length) && <div className="mt-4"><BodyReadings compact /></div>}
    </section>
  )
}
