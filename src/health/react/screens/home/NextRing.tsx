import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { DonutChart, DonutChartCenter, DonutChartPlot, type DonutSegment } from '@/components/charts/donut-chart'
import { NumberTicker } from '@/components/motion/number-ticker'
import { haptics } from '../../../core/haptics'

/** How long a tapped segment stays picked out before the middle goes back to the count. */
const HOLD_MS = 3500

/**
 * The day as a ring, at the top of Next: one segment for each thing in it, in that thing's own colour. A thing that is done is filled, one that
 * is still to do is a lighter wash of its colour, so the ring closes up as the day goes. The number of things done rolls in the middle. Pointing at
 * a segment (a computer) or tapping it (a phone) swaps the middle for that thing's name and time, and a tap on the middle, or a few seconds, puts
 * the count back (Donut Chart's linked centre; its own hover only works with a mouse, so the tap is worked out here from where it landed).
 * beUI's Donut Chart (no legend: the list below is the legend) and Number Ticker; `ai-scope` gives them the app's colours. Its own grey track
 * is taken away: under a wash of colour it only made the ring look muddy.
 */
export function NextRing({ segments, times, done, total }: { segments: readonly DonutSegment[]; times: Record<string, string>; done: number; total: number }) {
  const [active, setActive] = useState<string | null>(null)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  /** A tap on the ring: the segment under it (they are all the same size, laid clockwise from the top), or none on the middle or outside. */
  const tap = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return // a mouse points: the hover has it
    const box = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - (box.left + box.width / 2)
    const dy = e.clientY - (box.top + box.height / 2)
    const reach = Math.hypot(dx, dy) / (box.width / 2)
    window.clearTimeout(timer.current)
    if (reach < 0.5 || reach > 1.1 || segments.length === 0) {
      setActive(null)
      return
    }
    const turn = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360
    const at = segments[Math.min(segments.length - 1, Math.floor((turn / 360) * segments.length))]
    haptics.select()
    setActive((cur) => (cur === at.id ? null : at.id))
    timer.current = window.setTimeout(() => setActive(null), HOLD_MS)
  }

  return (
    <DonutChart className="ai-scope w-[6.5rem]" segments={segments} thickness={22} gap={8} activeId={active} onActiveChange={setActive} label={`${done} of ${total} things done today`}>
      <div onPointerUp={tap} className="size-[6.5rem] touch-manipulation">
      <DonutChartPlot className="size-[6.5rem] max-w-none [&_circle]:stroke-transparent">
        <DonutChartCenter>
          {(segment) =>
            segment ? (
              <span className="flex max-w-[4.25rem] flex-col items-center leading-tight">
                <span className="line-clamp-2 text-[0.8125rem] font-semibold text-ink">{segment.name}</span>
                <span className="mt-0.5 text-[0.6875rem] text-ink-2">{times[segment.id]}</span>
              </span>
            ) : (
              <span className="flex flex-col items-center leading-none">
                <NumberTicker value={done} className="text-[1.75rem] font-semibold tracking-tight text-ink" />
                <span className="mt-1 text-[0.8125rem] text-ink-2">{`of ${total}`}</span>
              </span>
            )
          }
        </DonutChartCenter>
      </DonutChartPlot>
      </div>
    </DonutChart>
  )
}
