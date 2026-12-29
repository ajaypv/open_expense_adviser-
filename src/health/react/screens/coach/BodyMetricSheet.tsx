import { RiCloseLine, RiSparklingLine } from '@remixicon/react'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { Button } from '@/components/motion/button/base'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { change, fieldOf, fmt, scans } from '../../../data/bodyScan'
import type { ScanKey } from '../../../data/bodyScan'

/** What each number means, in a line: shown under the chart, as in the scale's own app. */
const ABOUT: Partial<Record<ScanKey, string>> = {
  weight: 'Your total body weight on the scale: fat, muscle, water, bone and everything else together.',
  bmi: 'Body mass index compares your weight with your height. It does not tell fat from muscle, so read it with body fat.',
  bodyFat: 'The share of your body weight that is fat tissue.',
  muscleMass: 'The total weight of muscle in your body, including the muscles you move and those of your organs.',
  bodyWater: 'The share of your body weight that is water. It moves with how much you drink, eat and sweat.',
  visceralFat: 'Fat stored deep in the belly around your organs. Too much of it raises health risks more than fat under the skin.',
  bmr: 'Basal metabolic rate: the calories your body burns at rest in a day, before any movement.',
  bodyScore: 'The scale’s overall score out of 100 for your body composition.',
}
const date = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })

function Trend({ k, points }: { k: ScanKey; points: { day: string; value: number }[] }) {
  if (points.length < 2) return <p className="text-body-2-regular text-text-secondary">Add another scan with this measurement to see a trend.</p>
  const vals = points.map((point) => point.value)
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1
  const last = points.length - 1
  const x = (i: number) => 12 + (i / last) * 296
  const y = (v: number) => hi === lo ? 50 : 12 + (1 - (v - lo) / span) * 76
  return (
    <figure className="rounded-3xl bg-background-secondary-default p-3">
      <svg viewBox="0 0 320 100" role="img" aria-label={`${fieldOf(k).label} over ${points.length} readings, from ${fmt(k, vals[0])} to ${fmt(k, vals[last])}`} className="w-full">
        <polyline fill="none" stroke="var(--h-body)" strokeOpacity="0.35" strokeWidth="2" points={vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
        {vals.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={i === last ? 5 : 3.5} fill="var(--bg)" stroke="var(--h-body)" strokeWidth="2" />)}
      </svg>
      <figcaption className="flex justify-between gap-2 text-caption-1-regular text-text-secondary">
        <span><b className="block text-body-2-semibold text-text-primary">{fmt(k, vals[0])}</b>{date(points[0].day)}</span>
        <span className="text-end"><b className="block text-body-2-semibold text-text-primary">{fmt(k, vals[last])}</b>{date(points[last].day)}</span>
      </figcaption>
    </figure>
  )
}

export function BodyMetricSheet({ k, onClose, onAsk }: { k: ScanKey; onClose: () => void; onAsk: (q: string) => void }) {
  const fade = useScrollFade()
  const all = scans()
  const points = all.filter((s) => s.values[k] !== undefined).slice(0, 12).reverse().flatMap((s) => {
    const value = s.values[k]
    return value === undefined ? [] : [{ day: s.day, value }]
  })
  const latest = points.at(-1)
  const f = fieldOf(k)
  const word = all[0]?.labels?.[k]
  const delta = all.length > 1 ? change(all[0], all[1], k) : null
  const unit = k === 'bodyScore' ? '/ 100' : f.unit
  const changeUnit = f.unit === '%' ? 'percentage points' : f.unit
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} className="flex max-h-[85dvh] flex-col gap-3 rounded-3xl border-border-button-default bg-background-primary-default p-4 motion-reduce:animate-none sm:max-w-md">
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="text-title-3-semibold text-text-primary">{f.label}</DialogTitle>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close" className="size-11 rounded-full text-text-primary"><RiCloseLine aria-hidden="true" className="size-5" /></Button>
          </DialogClose>
        </div>
        <div className="relative min-h-0">
          <div onScroll={fade.onScroll} className="flex h-full flex-col gap-3 overflow-y-auto overscroll-contain">
            {latest && <div className="flex flex-col gap-1">
              <p className="text-title-1-medium text-text-primary tabular-nums">{fmt(k, latest.value)} <span className="text-body-medium text-text-secondary">{unit}</span></p>
              {delta !== null && <p className="text-body-2-medium text-text-primary">
                {delta === 0 ? 'No change' : `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta)} ${changeUnit}`.trim()} since the previous scan
              </p>}
              {word && <p className="text-caption-1-regular text-text-secondary">Scale label: {word}</p>}
            </div>}
            <Trend k={k} points={points} />
            <DialogDescription className="text-body-2-regular text-text-secondary">{ABOUT[k]}</DialogDescription>
          </div>
          <ScrollFade progress={fade.progress} />
        </div>
        <Button className="min-h-11 rounded-xl text-body-2-medium" onClick={() => { onClose(); onAsk(`Tell me about my ${f.label.toLowerCase()} and what I should do about it.`) }}>
          <RiSparklingLine aria-hidden="true" className="size-4" />Ask Coach
        </Button>
      </DialogContent>
    </Dialog>
  )
}
