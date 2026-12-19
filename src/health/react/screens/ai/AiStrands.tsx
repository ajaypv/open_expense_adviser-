/**
 * The AI's look: flowing strands that idle while nothing is happening and speed up while an answer is on its way.
 * It sits on the AI page and in the empty chat. Decoration only, so it is hidden from screen readers; with reduced motion it barely moves.
 */
import Strands from '@/components/Strands'
import { cn } from '@/lib/utils'
import { useReducedMotion } from 'motion/react'
import { useDark } from '../home/BeamStage'

export function AiStrands({ working = false, className }: { working?: boolean; className?: string }) {
  const dark = useDark()
  const still = useReducedMotion()
  return (
    <div aria-hidden="true" className={cn('pointer-events-none relative', className)}>
      <Strands
        count={3}
        speed={still ? 0.15 : working ? 1.8 : 0.8}
        energy={working ? 0.95 : 0.4}
        listening={working && !still}
        lightMode={!dark}
        interactive={false}
        clickPulse={false}
        intro={!still}
        maxDevicePixelRatio={1.5}
      />
    </div>
  )
}
