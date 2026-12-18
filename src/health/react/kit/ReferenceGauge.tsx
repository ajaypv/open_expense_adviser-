import { motion, useInView, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AnimatedNumber } from '@/components/motion/animated-number'
import { cx } from '@/utils/cx'

const ringPath = 'M100 8 H126 C164 8 192 36 192 74 V126 C192 164 164 192 126 192 H74 C36 192 8 164 8 126 V74 C8 36 36 8 74 8 Z'
const stressPath = 'M8 172 V100 C8 49 39 20 80 20 H120 C161 20 192 49 192 100 V172'
export const GAUGE_DURATION = 2

export function ReferenceGauge({ value, max = 100, color, label, compact = false, missing = false, stress = false, replay = true, formatValue, wide = false, caption, status, count, valueCaption, borderMarkers = [], borderMode = 'persistent', children }: {
  value: number; max?: number; color: string; label: string; compact?: boolean; missing?: boolean; stress?: boolean; replay?: boolean; formatValue?: (value: number) => string; wide?: boolean; caption?: string; status?: string; count?: number; valueCaption?: string
  borderMarkers?: readonly { label: string; color: string; position: number }[]
  borderMode?: 'persistent' | 'outline'
  children?: ReactNode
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
  const outline = wide && borderMode === 'outline'
  const strokeFraction = outline ? 1 : fraction
  const [markersVisible, setMarkersVisible] = useState(false)
  const markerTimer = useRef<ReturnType<typeof window.setTimeout> | null>(null)
  const markerFrame = useRef<number | null>(null)
  const revealMarkers = useCallback(() => {
    if (markerTimer.current !== null || markerFrame.current !== null) return
    // Let Motion paint the final SVG frame before starting the hold.
    markerFrame.current = window.requestAnimationFrame(() => {
      markerFrame.current = null
      markerTimer.current = window.setTimeout(() => setMarkersVisible(true), 5000)
    })
  }, [])
  useEffect(() => {
    setMarkersVisible(false)
    if (wide && shown && ((missing && !outline) || duration === 0)) revealMarkers()
    return () => {
      if (markerTimer.current !== null) window.clearTimeout(markerTimer.current)
      if (markerFrame.current !== null) window.cancelAnimationFrame(markerFrame.current)
      markerTimer.current = null
      markerFrame.current = null
    }
  }, [wide, shown, missing, fraction, duration, outline, revealMarkers])
  const format = formatValue ?? ((current: number) => `${max === 21 || stress ? current.toFixed(1) : Math.round(current)}${max === 100 ? '%' : ''}`)
  const reading = (
    <span style={{ transform: 'scaleX(0.82)' }} className={cx('inline-block tabular-nums', compact ? 'text-title-2-bold' : 'text-display-1-bold')}>
      {missing ? '--' : shown ? <AnimatedNumber value={value} duration={duration} ease="linear" startOnView={false} format={format} /> : format(0)}
    </span>
  )

  return (
    <motion.div ref={ref} role={wide && children ? 'group' : 'img'} aria-label={wide && children ? label : `${label}: ${missing ? 'not recorded' : format(value)}${caption ? `, ${count === undefined ? '' : `${count} `}${caption}` : ''}${wide && borderMarkers.length ? `, ${borderMarkers.map((marker) => marker.label).join(', ')}` : ''}`} className={cx('health-reference-gauge relative mx-auto w-full', wide ? children ? 'h-20' : 'h-16' : compact ? 'aspect-square max-w-24' : 'aspect-square max-w-52')}
      initial={reduce || compact || !replay ? false : { scale: 0.4 }}
      animate={shown ? { scale: 1 } : undefined}
      transition={{ duration: reduce ? 0 : 0.55, ease: [0.2, 0.7, 0.3, 1] }}>
      <svg viewBox={wide ? undefined : '0 0 200 200'} className="size-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={gradient} x1="0" x2="1"><stop stopColor="var(--axis)" /><stop offset="0.55" stopColor={color} /><stop offset="1" stopColor="var(--h-sleep)" /></linearGradient>
          <linearGradient id={needle} gradientUnits="userSpaceOnUse" x1="100" x2="100" y1="65" y2="20"><stop stopColor="var(--ink)" stopOpacity="0" /><stop offset="1" stopColor="var(--ink)" /></linearGradient>
        </defs>
        {wide ? (
          <>
            <rect x="4" y="4" width="calc(100% - 8px)" height="calc(100% - 8px)" rx="24" fill="none" stroke="var(--axis)" strokeWidth="4" />
            {(!missing || outline) && <motion.rect x="4" y="4" width="calc(100% - 8px)" height="calc(100% - 8px)" rx="24" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
              initial={{ pathLength: reduce || !replay ? strokeFraction : 0 }}
              animate={{ pathLength: shown ? strokeFraction : 0 }}
              transition={{ duration, ease: 'linear' }}
              onAnimationComplete={(definition) => {
                if (shown && duration > 0 && !markersVisible && typeof definition === 'object' && 'pathLength' in definition && definition.pathLength === strokeFraction) revealMarkers()
              }} />}
            {markersVisible && borderMarkers.map((marker) => (
              <motion.circle key={marker.label} cx={`${marker.position}%`} cy="calc(100% - 4px)" r="4" fill={marker.color} stroke="var(--bg)" strokeWidth="2"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.35 }}>
                <title>{marker.label}</title>
              </motion.circle>
            ))}
          </>
        ) : <path d={path} fill="none" stroke={stress ? `url(#${gradient})` : 'var(--axis)'} strokeWidth={compact ? 8 : 7} strokeLinecap="round" />}
        {!wide && !stress && !missing && <motion.path d={path} fill="none" stroke={color} strokeWidth={compact ? 8 : 7} strokeLinecap="round"
          initial={{ pathLength: reduce || !replay ? fraction : 0 }}
          animate={{ pathLength: shown ? fraction : 0 }}
          transition={{ duration, ease: 'linear' }} />}
        {stress && !missing && <motion.g initial={false} animate={{ rotate: shown ? -90 + fraction * 180 : -90 }} style={{ transformOrigin: '100px 112px' }} transition={{ duration, ease: 'linear' }}>
          <path d="M100 65 L100 20" stroke={`url(#${needle})`} strokeWidth="5" strokeLinecap="round" />
        </motion.g>}
      </svg>
      <div aria-hidden={wide && children ? undefined : true} className={cx('absolute inset-0 items-center text-text-primary', !(wide && children) && 'pointer-events-none', wide ? 'grid grid-cols-3 gap-2 px-5' : 'flex flex-col justify-center', stress && 'pt-12')}>
        {wide ? (
          children ?? <>
            <span className="flex min-w-0 flex-col items-center text-center">
              <span className="text-body-2-semibold">{label}</span>
              {status && <span className="text-caption-2-regular text-text-secondary">{status}</span>}
            </span>
            <span className="flex flex-col items-center justify-center border-s border-e border-separator-border">
              {reading}
              {valueCaption && <span className="text-caption-2-regular text-text-secondary">{valueCaption}</span>}
            </span>
            <span className="flex min-w-0 flex-col items-center text-center">
              {count !== undefined && <span className="text-title-2-bold tabular-nums">{count.toLocaleString()}</span>}
              {caption && <span className="text-caption-2-regular text-text-secondary">{caption}</span>}
            </span>
          </>
        ) : <>{reading}{!compact && <span className="text-body-2-medium">{label}</span>}</>}
      </div>
      {stress && <div aria-hidden="true" className="absolute inset-x-0 bottom-0 flex justify-between text-caption-2-regular text-text-secondary"><span>{format(0)}</span><span>{format(max)}</span></div>}
    </motion.div>
  )
}
