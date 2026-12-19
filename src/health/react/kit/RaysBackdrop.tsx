import { useState } from 'react'
import { cn } from '@/lib/utils'
import LightRays from './LightRays'

/** Dark when the page is: forced by the theme setting, or left to the phone's own setting. */
export const pageIsDark = () => {
  const forced = document.documentElement.dataset.theme
  if (forced === 'dark') return true
  if (forced === 'light') return false
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
}

/**
 * A soft beam of light from the top edge of its box, behind whatever is drawn over it: set it `absolute` with `-z-10` inside an `isolate`
 * parent. Tuned for a phone: no cursor effects, a low pixel ratio and slow drift, printed as ink on a light page and as light on a dark one,
 * fading out towards the bottom so it has no hard edge. `strength` (0 to 1) widens and brightens the beam. It draws nothing where the browser
 * has no WebGL 2 (or no observers, as in the tests), and holds still for people who ask for less motion.
 */
export function RaysBackdrop({ color, darkColor = color, strength = 0.6, className }: { color: string; darkColor?: string; strength?: number; className?: string }) {
  const [dark] = useState(pageIsDark)
  if (typeof ResizeObserver === 'undefined' || typeof IntersectionObserver === 'undefined') return null
  const s = Math.min(1, Math.max(0, strength))
  return (
    <div aria-hidden="true" className={cn('pointer-events-none overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,#000_28%,#000_48%,transparent)]', className)}>
      <LightRays
        raySharpness={0.55}
        raysOrigin="top-center"
        raysColor={dark ? darkColor : color}
        lightMode={!dark}
        followMouse={false}
        cursorShadow={false}
        clickPulse={false}
        maxDevicePixelRatio={1.5}
        raysSpeed={0.5}
        lightSpread={0.3 + 0.3 * s}
        rayLength={2.2}
        glow={0.25 + 0.4 * s}
        haze={0.1}
        intensity={0.9 + 0.7 * s}
        opacity={dark ? 0.8 : 0.85}
      />
    </div>
  )
}
