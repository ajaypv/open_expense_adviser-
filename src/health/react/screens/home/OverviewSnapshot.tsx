import { RiFootprintLine, RiHeartPulseLine, RiPulseLine, RiShieldCheckLine } from '@remixicon/react'
import { useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { LEVELS, levelOf } from '../../../data/stress'
import { vitals } from '../../../data/vitals'
import { stepGoal } from '../../../data/walking'
import { useVersion } from '../../kit/useVersion'
import { stepsOn } from './homeData'
import { MonitorPages, type MonitorKind } from './MonitorPages'

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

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
  const stamp = (at: string) => dayKey(at) === dayKey(data.now) ? clock.format(new Date(at)) : new Date(at).toLocaleDateString([], { month: 'short', day: 'numeric' })
  const tiles = [
    { title: 'Steps', value: steps !== null ? Math.round(steps).toLocaleString() : '--', sub: steps !== null ? steps >= goal ? 'Today · Goal reached' : `${Math.round(goal - steps).toLocaleString()} to daily goal` : 'No steps shared today', icon: RiFootprintLine, color: 'var(--health-strain)', run: () => setMonitor('steps') },
    { title: 'Heart rate', value: heart ? `${Math.round(heart.value)} bpm` : '--', at: heart?.at, sub: heart ? 'Latest reading' : 'No reading yet', icon: RiHeartPulseLine, color: 'var(--health-recovery)', run: () => setMonitor('heart') },
    { title: 'Vitals in range', value: compared.length ? `${within} of ${compared.length}` : signals.length ? 'Calibrating' : 'No readings', sub: compared.length ? 'In your usual range' : signals.length ? 'Learning your usual range' : 'No vitals shared yet', icon: RiShieldCheckLine, color: compared.length ? allIn ? 'var(--health-recovery)' : 'var(--health-sleep)' : 'var(--ink-2)', run: () => setMonitor('health') },
    { title: 'Stress estimate', value: stress ? LEVELS[levelOf(stress.score)] : 'No reading', at: stress?.at, sub: stress ? `${Math.round(stress.score)}/100` : 'Needs resting heart rate data', icon: RiPulseLine, color: 'var(--ink-2)', run: () => setMonitor('stress') },
  ]

  return (
    <>
      <div role="group" aria-label="Health snapshot" className="@container grid grid-cols-2 border-t border-separator-border py-1">
        {tiles.map((tile) => (
          <Button key={tile.title} variant="ghost" onClick={tile.run} aria-description={tile.sub}
            className="h-auto min-h-12 min-w-0 justify-start gap-1 whitespace-normal rounded-xl px-1 py-1 text-start outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring @min-[19rem]:gap-2 @min-[19rem]:px-2">
            <span className="health-overview-icon grid size-6 shrink-0 place-items-center rounded-full @min-[19rem]:size-8" style={{ color: tile.color }}><tile.icon aria-hidden="true" className="size-4" /></span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-caption-1-regular text-text-secondary">{tile.title}</span>
              <span className="flex flex-wrap items-baseline gap-x-1.5 text-body-semibold text-text-primary tabular-nums">
                {tile.value}
                {tile.at && <time dateTime={tile.at} className="text-caption-2-regular text-text-secondary">{stamp(tile.at)}</time>}
              </span>
            </span>
          </Button>
        ))}
      </div>
      {monitor && <MonitorPages kind={monitor} data={data} onClose={() => setMonitor(null)} />}
    </>
  )
}
