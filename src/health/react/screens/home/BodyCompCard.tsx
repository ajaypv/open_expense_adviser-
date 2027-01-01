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

  const openFull = () => {
    haptics.select()
    openVitalsOn('body')
    setTab('vitals')
  }

  return (
    <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4 transition active:scale-[0.99]">
      <button
        type="button"
        onClick={openFull}
        className="w-full text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        aria-label="Open full Body Composition view in Vitals"
      >
        <CardHeader className="gap-1 px-4 pb-3">
          <CardTitle className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-text-primary">
            <RiScales3Line aria-hidden="true" className="size-4 text-text-secondary" />
            Body comp
          </CardTitle>
          <CardAction className="flex items-center gap-1.5">
            {score !== null && (
              <Badge
                variant="secondary"
                className="tabular-nums text-[10.5px] font-bold"
                style={{ color: 'var(--health-recovery, #2E947F)' }}
              >
                Score {score}
              </Badge>
            )}
            <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
          </CardAction>
        </CardHeader>

        <CardContent className="px-4">
          {/* 4 high-signal metrics, each with its own individual mini range bar */}
          <div className="grid grid-cols-4 gap-2">
            {[
              {
                label: 'Fat',
                value: fatPct !== null ? `${r1(fatPct)}%` : '–',
                sub: fatKg !== null ? `${r1(fatKg)} kg` : '–',
                color: fatHigh ? '#F59E0B' : '#10B981',
                pct: fatPct !== null ? Math.min(100, Math.max(8, (fatPct / 32) * 100)) : 0,
              },
              {
                label: 'Visceral',
                value: visceral !== null ? `${r1(visceral)}` : '–',
                sub: viscHigh ? 'Caution' : visceral !== null ? 'Safe' : '–',
                color: viscHigh ? '#F59E0B' : '#10B981',
                pct: visceral !== null ? Math.min(100, Math.max(8, (visceral / 16) * 100)) : 0,
              },
              {
                label: 'Muscle',
                value: skelPct !== null ? `${r1(skelPct)}%` : '–',
                sub: skelKg !== null ? `${r1(skelKg)} kg` : '–',
                color: '#10B981',
                pct: skelPct !== null ? Math.min(100, Math.max(8, (skelPct / 55) * 100)) : 0,
              },
              {
                label: 'Water',
                value: waterPct !== null ? `${r1(waterPct)}%` : '–',
                sub: waterPct !== null ? 'TBW' : '–',
                color: '#38BDF8',
                pct: waterPct !== null ? Math.min(100, Math.max(8, (waterPct / 70) * 100)) : 0,
              },
            ].map((item) => (
              <div key={item.label} className="flex flex-col gap-1 rounded-xl bg-background-secondary-default/55 px-2.5 py-2">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-text-secondary">{item.label}</span>
                <span className="tabular-nums text-body-2-semibold font-bold leading-none" style={{ color: item.color }}>
                  {item.value}
                </span>
                <span className="tabular-nums truncate text-[9.5px] text-text-secondary">{item.sub}</span>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-ink/15">
                  <div className="h-full rounded-full" style={{ width: `${item.pct}%`, backgroundColor: item.color }} />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </button>
    </Card>
  )
}
