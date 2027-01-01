/**
 * 2x2 Bento Health Snapshot grid matching the reference HTML layout,
 * built with shadcn/ui (Card) and Tailwind CSS semantic tokens.
 */
import { RiArrowRightSLine, RiCheckLine, RiFootprintLine, RiHeartPulseLine, RiInformationLine } from '@remixicon/react'
import { useState } from 'react'
import { Card } from '@/components/ui/card'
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
  const outside = compared.filter((v) => v.status !== 'within')
  const allIn = compared.length > 0 && within === compared.length
  const stress = data.stress?.now
  const stressScale = stress ? ((stress.score / 100) * 3).toFixed(1) : null
  const steps = stepsOn(data, data.now, data.now)
  const goal = stepGoal()
  const heart = data.byId.get('heartRate')?.latest
  const rhr = data.insights?.trends.restingLatest
  const rhrBase = data.insights?.trends.restingBaseline
  const rhrDiff = rhr !== null && rhr !== undefined && rhrBase !== null && rhrBase !== undefined ? Math.round(rhr - rhrBase) : null

  const stamp = (at: string) =>
    dayKey(at) === dayKey(data.now)
      ? clock.format(new Date(at))
      : new Date(at).toLocaleDateString([], { month: 'short', day: 'numeric' })

  const tiles = [
    {
      title: 'Health monitor',
      value: compared.length ? (outside.length > 0 ? `${within}/${compared.length} in range` : 'Within range') : signals.length ? 'Calibrating' : 'No readings',
      sub: compared.length ? (outside.length > 0 ? `${outside.length} outside range` : `${within}/${compared.length} metrics`) : 'Learning usual range',
      icon: outside.length > 0 ? <RiInformationLine aria-hidden="true" className="size-4.5" /> : <RiCheckLine aria-hidden="true" className="size-4.5" />,
      color: compared.length ? (allIn ? 'var(--health-recovery)' : 'var(--health-sleep)') : 'var(--ink-2)',
      alert: outside.length > 0,
      run: () => setMonitor('health'),
    },
    {
      title: 'Stress monitor',
      value: stress ? LEVELS[levelOf(stress.score)] : 'No reading',
      sub: stress?.at ? stamp(stress.at) : 'Needs resting HR',
      icon: <span className="tabular-nums text-[13px] font-bold leading-none">{stressScale ?? '–'}</span>,
      color: stress ? (stress.score < 30 ? 'var(--health-strain)' : stress.score < 60 ? 'var(--health-recovery)' : 'var(--health-sleep)') : 'var(--ink-2)',
      alert: false,
      run: () => setMonitor('stress'),
    },
    {
      title: 'Steps',
      value: steps !== null ? Math.round(steps).toLocaleString() : '--',
      sub: steps !== null ? (steps >= goal ? 'Goal reached' : goal.toLocaleString()) : 'No steps today',
      icon: <RiFootprintLine aria-hidden="true" className="size-4.5" />,
      color: 'var(--health-strain)',
      alert: false,
      run: () => setMonitor('steps'),
    },
    {
      title: 'Heart rate',
      value: heart ? `${Math.round(heart.value)}` : '--',
      sub: heart
        ? rhrDiff !== null && Math.abs(rhrDiff) >= 3
          ? `${Math.round(rhrBase!)} ${rhrDiff > 0 ? `▲ +${rhrDiff}` : `▼ ${rhrDiff}`}`
          : heart.at
            ? `bpm · ${stamp(heart.at)}`
            : 'bpm'
        : 'No reading yet',
      icon: <RiHeartPulseLine aria-hidden="true" className="size-4.5" />,
      color: rhrDiff !== null && rhrDiff >= 5 ? 'var(--health-sleep)' : 'var(--health-recovery)',
      alert: rhrDiff !== null && rhrDiff >= 5,
      run: () => setMonitor('heart'),
    },
  ]

  return (
    <>
      <div role="group" aria-label="Health snapshot" className="grid grid-cols-2 gap-2.5">
        {tiles.map((tile) => (
          <Card
            key={tile.title}
            className="health-reference-card gap-0 rounded-2xl border-border-button-default p-0 shadow-none transition"
            style={tile.alert ? { borderColor: 'color-mix(in srgb, var(--health-sleep) 45%, transparent)' } : undefined}
          >
            <button
              type="button"
              onClick={tile.run}
              aria-description={tile.sub}
              className="flex min-h-28 w-full flex-col justify-between rounded-2xl p-3.5 text-start outline-none transition active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <div className="w-full">
                <div className="flex items-center justify-between gap-1">
                  <span className="tabular-nums truncate text-body-semibold font-bold text-text-primary">
                    {tile.value}
                  </span>
                  <RiArrowRightSLine
                    aria-hidden="true"
                    className="size-4 shrink-0 text-text-secondary rtl:rotate-180"
                    style={tile.alert ? { color: tile.color } : undefined}
                  />
                </div>
                <p className="tabular-nums mt-0.5 truncate text-caption-1-regular text-text-secondary">
                  {tile.sub}
                </p>
              </div>

              <div className="mt-3 flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-background-secondary-default text-text-primary"
                  style={{ color: tile.color }}
                >
                  {tile.icon}
                </span>
                <span className="min-w-0 truncate text-caption-1-medium text-text-primary">
                  {tile.title}
                </span>
              </div>
            </button>
          </Card>
        ))}
      </div>
      {monitor && <MonitorPages kind={monitor} data={data} onClose={() => setMonitor(null)} />}
    </>
  )
}
