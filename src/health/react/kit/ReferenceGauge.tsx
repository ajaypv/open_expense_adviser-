import { motion, useInView, useReducedMotion } from 'motion/react'
import { useId, useRef } from 'react'
import { AnimatedNumber } from '@/components/motion/animated-number'
import { cx } from '@/utils/cx'

const ringPath = 'M100 8 H126 C164 8 192 36 192 74 V126 C192 164 164 192 126 192 H74 C36 192 8 164 8 126 V74 C8 36 36 8 74 8 Z'
const stressPath = 'M8 172 V100 C8 49 39 20 80 20 H120 C161 20 192 49 192 100 V172'
export const GAUGE_DURATION = 2

export function ReferenceGauge({ value, max = 100, color, label, compact = false, missing = false, stress = false, replay = true, formatValue }: {
  value: number; max?: number; color: string; label: string; compact?: boolean; missing?: boolean; stress?: boolean; replay?: boolean; formatValue?: (value: number) => string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const visible = useInView(ref, { once: true, amount: 0.6 })
  const reduce = useReducedMotion()
  const gradient = useId()
  const needle = useId()
  const shown = visible || reduce || !replay
  const fraction = Math.min(1, Math.max(0, value / max))
  const path = stress ? stressPath : ringPath
  const duration = reduce || !replay ? 0 : GAUGE_DURATION
  const format = formatValue ?? ((current: number) => `${max === 21 || stress ? current.toFixed(1) : Math.round(current)}${max === 100 ? '%' : ''}`)

  return (
    <motion.div ref={ref} role="img" aria-label={`${label}: ${missing ? 'not recorded' : format(value)}`} className={cx('health-reference-gauge relative mx-auto aspect-square w-full', compact ? 'max-w-24' : 'max-w-52')}
      initial={reduce || compact || !replay ? false : { scale: 0.4 }}
      animate={shown ? { scale: 1 } : undefined}
      transition={{ duration: reduce ? 0 : 0.55, ease: [0.2, 0.7, 0.3, 1] }}>
      <svg viewBox="0 0 200 200" className="size-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={gradient} x1="0" x2="1"><stop stopColor="var(--axis)" /><stop offset="0.55" stopColor={color} /><stop offset="1" stopColor="var(--h-sleep)" /></linearGradient>
          <linearGradient id={needle} gradientUnits="userSpaceOnUse" x1="100" x2="100" y1="65" y2="20"><stop stopColor="var(--ink)" stopOpacity="0" /><stop offset="1" stopColor="var(--ink)" /></linearGradient>
        </defs>
        <path d={path} fill="none" stroke={stress ? `url(#${gradient})` : 'var(--axis)'} strokeWidth={compact ? 8 : 7} strokeLinecap="round" />
        {!stress && !missing && <motion.path d={path} fill="none" stroke={color} strokeWidth={compact ? 8 : 7} strokeLinecap="round"
          initial={{ pathLength: reduce || !replay ? fraction : 0 }}
          animate={{ pathLength: shown ? fraction : 0 }}
          transition={{ duration, ease: 'linear' }} />}
        {stress && !missing && <motion.g initial={false} animate={{ rotate: shown ? -90 + fraction * 180 : -90 }} style={{ transformOrigin: '100px 112px' }} transition={{ duration, ease: 'linear' }}>
          <path d="M100 65 L100 20" stroke={`url(#${needle})`} strokeWidth="5" strokeLinecap="round" />
        </motion.g>}
      </svg>
      <div aria-hidden="true" className={cx('pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-text-primary', stress && 'pt-12')}>
        <span style={{ transform: 'scaleX(0.82)' }} className={cx('inline-block tabular-nums', compact ? 'text-title-2-bold' : 'text-display-1-bold')}>
          {missing ? '--' : shown ? <AnimatedNumber value={value} duration={duration} ease="linear" startOnView={false} format={format} /> : format(0)}
        </span>
        {!compact && <span className="text-body-2-medium">{label}</span>}
      </div>
      {stress && <div aria-hidden="true" className="absolute inset-x-0 bottom-0 flex justify-between text-caption-2-regular text-text-secondary"><span>{format(0)}</span><span>{format(max)}</span></div>}
    </motion.div>
  )
}
