import { RiArrowRightSLine, RiFootprintLine, RiHeartPulseLine, RiPulseLine, RiShieldCheckLine } from '@remixicon/react'
import { useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { dayKey, time } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { LEVELS, levelOf } from '../../../data/stress'
import { vitals } from '../../../data/vitals'
import { stepGoal } from '../../../data/walking'
import { useVersion } from '../../kit/useVersion'
import { stepsOn } from './homeData'
import { MonitorPages, type MonitorKind } from './MonitorPages'

export function OverviewSnapshot({ data }: { data: AppData }) {
  useVersion()
  const [monitor, setMonitor] = useState<MonitorKind | null>(null)
  const signals = vitals(data)
  const compared = signals.filter((v) => v.range)
  const within = compared.filter((v) => v.status === 'within').length
  const allIn = compared.length > 0 && within === compared.length
  const stress = data.stress?.now
  const steps = stepsOn(data, data.now, data.now)
  const goal = stepGoal()
  const heart = data.byId.get('heartRate')?.latest
  const stamp = (at: string) => dayKey(at) === dayKey(data.now) ? time(at) : new Date(at).toLocaleDateString([], { month: 'short', day: 'numeric' })
  const tiles = [
    { title: 'Health monitor', value: compared.length ? `${within} of ${compared.length}` : signals.length ? 'Calibrating' : 'No readings', sub: compared.length ? 'In your usual range' : signals.length ? 'Learning your usual range' : 'No vitals shared yet', icon: RiShieldCheckLine, color: compared.length ? allIn ? 'var(--health-recovery)' : 'var(--health-sleep)' : 'var(--ink-2)', run: () => setMonitor('health') },
    { title: 'Stress monitor', value: stress ? LEVELS[levelOf(stress.score)] : 'No reading', sub: stress ? `Local estimate · ${Math.round(stress.score)}/100 · ${stamp(stress.at)}` : 'Needs resting heart rate data', icon: RiPulseLine, color: 'var(--ink-2)', run: () => setMonitor('stress') },
    { title: 'Steps', value: steps !== null ? Math.round(steps).toLocaleString() : '--', sub: steps !== null ? steps >= goal ? 'Today · Goal reached' : `${Math.round(goal - steps).toLocaleString()} to daily goal` : 'No steps shared today', icon: RiFootprintLine, color: 'var(--health-strain)', run: () => setMonitor('steps') },
    { title: 'Heart rate', value: heart ? `${Math.round(heart.value)} bpm` : '--', sub: heart ? `Latest · ${stamp(heart.at)}` : 'No reading yet', icon: RiHeartPulseLine, color: 'var(--health-recovery)', run: () => setMonitor('heart') },
  ]

  return (
    <>
      <div role="group" aria-label="Health snapshot" className="grid grid-cols-2 gap-3">
        {tiles.map((tile) => (
          <Button key={tile.title} variant="ghost" onClick={tile.run} className="health-reference-card h-auto min-w-0 flex-col items-stretch justify-start gap-3 whitespace-normal rounded-3xl border border-border-button-default p-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring sm:p-4">
            <span className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-background-secondary-default" style={{ color: tile.color }}><tile.icon aria-hidden="true" className="size-4" /></span>
              <span className="text-caption-1-medium text-text-secondary">{tile.title}</span>
            </span>
            <span className="flex flex-col gap-1">
              <span className="flex items-center justify-between gap-1"><span className="text-title-3-semibold text-text-primary tabular-nums">{tile.value}</span><RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 text-text-secondary rtl:rotate-180" /></span>
              <span className="text-caption-2-regular text-text-secondary">{tile.sub}</span>
            </span>
          </Button>
        ))}
      </div>
      {monitor && <MonitorPages kind={monitor} data={data} onClose={() => setMonitor(null)} />}
    </>
  )
}
