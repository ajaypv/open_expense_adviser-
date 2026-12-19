import { cn } from '@/lib/utils'
import WakeSlider from './WakeSlider'

/**
 * How far along something is, drawn as a row of pill bars that fill from the left and rise in a small wake as they do (React Bits' Wake
 * Slider, as a meter). With a `label` it is a meter for a screen reader, which hears `valueText`; without, it is decoration and the figure
 * is written out beside it. `active` false holds it empty until the thing is on screen.
 */
export function WakeBars({
  fraction,
  color,
  label,
  valueText,
  active = true,
  loop = false,
  bars = 30,
  height = 26,
  restHeight = 12,
  gap = 3,
  className,
}: {
  /** 0 to 1; more or less is held to that. */
  fraction: number
  /** The lit bars: any CSS colour, including a `var(--…)`. */
  color: string
  label?: string
  valueText?: string
  active?: boolean
  /** The wake keeps travelling along the bars, over and over. */
  loop?: boolean
  bars?: number
  height?: number
  restHeight?: number
  gap?: number
  className?: string
}) {
  const pct = Math.round(Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0)) * 100)
  return (
    <WakeSlider
      readOnly
      value={pct}
      active={active}
      loop={loop}
      ariaLabel={label}
      formatValue={valueText === undefined ? (v) => `${v}%` : () => valueText}
      bars={bars}
      height={height}
      restHeight={restHeight}
      gap={gap}
      fillColor={color}
      trackColor="var(--surface-2)"
      crestColor={`color-mix(in oklab, ${color} 55%, white)`}
      sensitivity={1.5}
      glide={0.9}
      smoothing={160}
      reach={7}
      skew={0.75}
      className={cn('min-w-0', className)}
    />
  )
}
