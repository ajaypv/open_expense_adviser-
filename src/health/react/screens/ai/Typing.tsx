import { useEffect, useState } from 'react'
import { Message, MessageContent } from '@/components/ai-elements/message'
import { Shimmer } from '@/components/ai-elements/shimmer'
import { StrandsIcon } from '../../../ui/StrandsIcon'

/** A shimmering line while the answer is on its way, and, for a meal photo, the steps it goes through so the wait reads as progress. */
export function Typing({ label, steps }: { label: string; steps?: string[] }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!steps || steps.length < 2) return
    const tick = window.setInterval(() => setN((i) => Math.min(steps.length - 1, i + 1)), 1500)
    return () => window.clearInterval(tick)
  }, [steps])
  return (
    <Message from="assistant" role="status" aria-label={`${label}…`}>
      <MessageContent>
        <span className="flex items-center gap-2">
          <StrandsIcon size={16} className="shrink-0 animate-pulse" />
          <Shimmer as="span" className="text-sm" duration={1.6}>
            {steps ? steps[n] : `${label}…`}
          </Shimmer>
        </span>
      </MessageContent>
    </Message>
  )
}
