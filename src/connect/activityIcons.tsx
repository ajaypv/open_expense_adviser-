import { Activity, Dumbbell, Flame, Flower2, Footprints, Sparkles, type LucideIcon } from 'lucide-react'
import { motion, useReducedMotion, type TargetAndTransition } from 'motion/react'
import type { InterestId } from './data'

/** The icon for each kind of activity, shared by the map, the profile choices and the person bar. */
export const KIND_ICON: Record<InterestId, LucideIcon> = { running: Activity, walking: Footprints, yoga: Flower2, gym: Dumbbell, other: Sparkles }
export const KIND_VERB: Record<InterestId, string> = { running: 'Running', walking: 'Walking', yoga: 'Yoga', gym: 'Gym', other: 'Other' }

/**
 * A little motion for each icon, in the spirit of the Lucide Animated set: a dumbbell lifts, footprints take alternate steps, a flower sways, a
 * pulse line beats, a flame flickers. It plays a few times when the icon appears and then rests, so nothing animates forever (that keeps the
 * phone cool), and not at all when the person has asked for less motion.
 */
const MOTION: Record<InterestId | 'streak', { animate: TargetAndTransition; origin?: string }> = {
  running: { animate: { x: [0, 3, -2, 2, 0], scale: [1, 1.12, 1, 1.12, 1], transition: { duration: 1.1, repeat: 2, ease: 'easeInOut' } } },
  walking: { animate: { rotate: [0, -10, 10, -10, 0], y: [0, -1.5, 0, -1.5, 0], transition: { duration: 1.2, repeat: 2, ease: 'easeInOut' } } },
  yoga: { animate: { rotate: [0, 12, -12, 0], scale: [1, 1.1, 1.1, 1], transition: { duration: 1.8, repeat: 1, ease: 'easeInOut' } } },
  gym: { animate: { y: [0, -3, 0, -3, 0], rotate: [0, -10, 0, 10, 0], transition: { duration: 1.1, repeat: 2, ease: 'easeInOut' } } },
  other: { animate: { rotate: [0, 20, -20, 0], scale: [1, 1.2, 1, 1.2, 1], transition: { duration: 1.2, repeat: 1, ease: 'easeInOut' } } },
  streak: { animate: { scaleY: [1, 1.18, 0.94, 1.14, 1], scaleX: [1, 0.94, 1.04, 0.96, 1], rotate: [0, -4, 3, -3, 0], transition: { duration: 0.9, repeat: 3, ease: 'easeInOut' } }, origin: '50% 100%' },
}

export function AnimatedKindIcon({ kind, size = 20, className = '', play = true }: { kind: InterestId | 'streak'; size?: number; className?: string; play?: boolean }) {
  const calm = useReducedMotion()
  const Icon = kind === 'streak' ? Flame : KIND_ICON[kind]
  const m = MOTION[kind]
  return (
    <motion.span className={`inline-flex shrink-0 ${className}`} style={{ transformOrigin: m.origin ?? '50% 50%' }} animate={calm || !play ? undefined : m.animate} aria-hidden="true">
      <Icon size={size} strokeWidth={2.2} />
    </motion.span>
  )
}
