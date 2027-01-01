/**
 * Compact Home card showing the most important Body Composition metrics at a glance
 * (pulled live from Coach's `bodyScan.ts` store with weight fallback).
 * Tapping anywhere on the card opens Vitals directly on the full Body Comp view.
 */
import { useSyncExternalStore } from 'react'
import { RiArrowRightSLine, RiScales3Line } from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { haptics } from '../../../core/haptics'
import { latestScan, onScans, scanVersion } from '../../../data/bodyScan'
import type { AppData } from '../../../data/health'
import { weightPoints } from '../../../data/weight'
import { useHealthUi } from '../../HealthUi'
import { openVitalsOn } from '../VitalsMonitor'

const r1 = (n: number) => Math.round(n * 10) / 10

export function BodyCompCard({ data }: { data: AppData }) {
  const { setTab } = useHealthUi()
  useSyncExternalStore(onScans, scanVersion)

  const scan = latestScan()
  const v = scan?.values
  const pts = weightPoints(data.insights?.trends.weight)
  const kg = v?.weight ?? pts[pts.length - 1]?.kg ?? null
  if (kg === null && !scan) return null

  const fatPct = v?.bodyFat ?? null
  const fatKg = v?.fatMass ?? (kg !== null && fatPct !== null ? (kg * fatPct) / 100 : null)
  const muscleKg = v?.muscleMass ?? (kg !== null && fatKg !== null ? Math.max(0, kg - fatKg - kg * 0.039) : null)
  const skelKg = v?.skeletalMuscleMass ?? (muscleKg !== null ? muscleKg * 0.68 : null)
  const skelPct = kg !== null && skelKg !== null ? (skelKg / kg) * 100 : null
  const visceral = v?.visceralFat ?? null
  const waterPct = v?.bodyWater ?? null
  const score = v?.bodyScore !== undefined ? Math.round(v.bodyScore) : null

  const fatHigh = fatPct !== null && fatPct > 21
  const viscHigh = visceral !== null && visceral > 9
  const scoreTone = score === null ? '#10B981' : score >= 75 ? '#10B981' : score >= 55 ? '#F59E0B' : '#F43F5E'

  const openFull = () => {
    haptics.select()
    openVitalsOn('body')
    setTab('vitals')
  }

  const tiles = [
    {
      label: 'Body fat',
      value: fatPct !== null ? `${r1(fatPct)}%` : '–',
      sub: fatKg !== null ? `${r1(fatKg)} kg` : '',
      status: fatPct === null ? '–' : fatHigh ? 'Elevated' : 'Optimal',
      color: fatHigh ? '#F59E0B' : '#10B981',
      pct: fatPct !== null ? Math.min(100, Math.max(8, (fatPct / 32) * 100)) : 0,
      goalPct: (20 / 32) * 100,
    },
    {
      label: 'Visceral',
      value: visceral !== null ? `${r1(visceral)}` : '–',
      sub: visceral !== null ? 'level' : '',
      status: visceral === null ? '–' : viscHigh ? 'Caution' : 'Safe',
      color: viscHigh ? '#F59E0B' : '#10B981',
      pct: visceral !== null ? Math.min(100, Math.max(8, (visceral / 16) * 100)) : 0,
      goalPct: (9 / 16) * 100,
    },
    {
      label: 'Muscle',
      value: skelPct !== null ? `${r1(skelPct)}%` : '–',
      sub: skelKg !== null ? `${r1(skelKg)} kg` : '',
      status: skelPct === null ? '–' : skelPct >= 40 ? 'Strong' : 'Building',
      color: '#10B981',
      pct: skelPct !== null ? Math.min(100, Math.max(8, (skelPct / 55) * 100)) : 0,
      goalPct: (40 / 55) * 100,
    },
    {
      label: 'Water',
      value: waterPct !== null ? `${r1(waterPct)}%` : '–',
      sub: waterPct !== null ? 'TBW' : '',
      status: waterPct === null ? '–' : waterPct >= 50 ? 'Optimal' : 'Low',
      color: waterPct !== null && waterPct < 50 ? '#F59E0B' : '#38BDF8',
      pct: waterPct !== null ? Math.min(100, Math.max(8, (waterPct / 70) * 100)) : 0,
      goalPct: (50 / 70) * 100,
    },
  ]

  return (
    <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-5 transition active:scale-[0.99]">
      <button
        type="button"
        onClick={openFull}
        className="w-full text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        aria-label="Open full Body Composition view in Vitals"
      >
        <CardHeader className="items-center gap-2 px-5 pb-4">
          <CardTitle className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">
            <RiScales3Line aria-hidden="true" className="size-4 text-[#10B981]" />
            Body comp
          </CardTitle>
          <CardAction className="flex items-center gap-1.5">
            {score !== null && (
              <Badge
                variant="secondary"
                className="tabular-nums rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
                style={{
                  color: scoreTone,
                  backgroundColor:
                    scoreTone === '#10B981'
                      ? 'rgba(16, 185, 129, 0.14)'
                      : scoreTone === '#F59E0B'
                        ? 'rgba(245, 158, 11, 0.14)'
                        : 'rgba(244, 63, 94, 0.14)',
                }}
              >
                Score {score}
              </Badge>
            )}
            <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
          </CardAction>
        </CardHeader>

        <CardContent className="px-5">
          <div className="grid grid-cols-2 gap-2.5">
            {tiles.map((item) => (
              <div
                key={item.label}
                className="flex min-w-0 flex-col gap-2 rounded-2xl bg-background-secondary-default/60 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[10px] font-bold uppercase tracking-[0.08em] text-text-secondary">
                    {item.label}
                  </span>
                  <span
                    className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold"
                    style={{ color: item.color }}
                  >
                    <i aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.status}
                  </span>
                </div>

                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-[20px] font-bold leading-none tracking-tight text-text-primary">
                    {item.value}
                  </span>
                  {item.sub && (
                    <span className="truncate text-[11px] font-medium text-text-secondary">{item.sub}</span>
                  )}
                </div>

                <div className="relative h-1.5 w-full rounded-full bg-ink/12">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -inset-y-0.5 w-px bg-ink/45"
                    style={{ left: `${item.goalPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </button>
    </Card>
  )
}
