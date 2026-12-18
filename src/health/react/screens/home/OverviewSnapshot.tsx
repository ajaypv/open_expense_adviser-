import { RiArrowRightSLine, RiFootprintLine, RiHeartPulseLine, RiPulseLine, RiShieldCheckLine } from '@remixicon/react'
import { useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { dayKey, time } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { LEVELS, levelOf } from '../../../data/stress'
import { vitals } from '../../../data/vitals'
import { useHealthUi } from '../../HealthUi'
import { MonitorPages, type MonitorKind } from './MonitorPages'

export function OverviewSnapshot({ data }: { data: AppData }) {
  const { setTab } = useHealthUi()
  const [monitor, setMonitor] = useState<MonitorKind | null>(null)
  const signals = vitals(data)
  const compared = signals.filter((v) => v.range)
  const within = compared.filter((v) => v.status === 'within').length
  const allIn = compared.length > 0 && within === compared.length
  const stress = data.stress?.now
  const steps = data.byId.get('steps')?.today
  const heart = data.byId.get('heartRate')?.latest
  const stamp = (at: string) => dayKey(at) === dayKey(data.now) ? time(at) : new Date(at).toLocaleDateString([], { month: 'short', day: 'numeric' })
  const tiles = [
    { title: 'Health monitor', value: compared.length ? allIn ? 'Within range' : `${within} in range` : signals.length ? 'Calibrating' : 'No readings', sub: compared.length ? `${within}/${compared.length} compared with your usual` : signals.length ? 'Learning your usual range' : 'No vitals available yet', icon: RiShieldCheckLine, run: () => setMonitor('health') },
    { title: 'Stress monitor', value: stress ? LEVELS[levelOf(stress.score)] : 'No reading', sub: stress ? `Local estimate · ${Math.round(stress.score)}/100 · ${stamp(stress.at)}` : 'Needs resting heart rate data', icon: RiPulseLine, run: () => setMonitor('stress') },
    { title: 'Steps', value: steps !== undefined ? Math.round(steps).toLocaleString() : '--', sub: 'Today', icon: RiFootprintLine, run: () => setTab('activity') },
    { title: 'Heart rate', value: heart ? `${Math.round(heart.value)} bpm` : '--', sub: heart ? `Latest · ${stamp(heart.at)}` : 'No reading yet', icon: RiHeartPulseLine, run: () => setMonitor('heart') },
  ]

  return (
    <>
      <div role="group" aria-label="Health snapshot" className="grid grid-cols-2 gap-3">
        {tiles.map((tile) => (
          <Button key={tile.title} variant="ghost" onClick={tile.run} className="health-reference-card h-auto min-w-0 flex-col items-stretch gap-3 whitespace-normal rounded-3xl border p-4 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <span className="flex items-center justify-between gap-2 text-text-secondary">
              <span className="flex size-8 items-center justify-center rounded-full bg-background-secondary-default"><tile.icon aria-hidden="true" className="size-4" /></span>
              <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
            </span>
            <span className="flex flex-col gap-1">
              <span className="text-caption-1-medium text-text-secondary">{tile.title}</span>
              <span className="text-body-semibold text-text-primary tabular-nums">{tile.value}</span>
              <span className="text-caption-2-regular text-text-secondary">{tile.sub}</span>
            </span>
          </Button>
        ))}
      </div>
      {monitor && <MonitorPages kind={monitor} data={data} onClose={() => setMonitor(null)} />}
    </>
  )
}
