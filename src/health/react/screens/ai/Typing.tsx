import { useEffect, useState } from 'react'

/** Three dots that pulse while the answer is on its way, and, for a meal photo, the steps it goes through so the wait reads as progress. */
export function Typing({ label, steps }: { label: string; steps?: string[] }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!steps || steps.length < 2) return
    const tick = window.setInterval(() => setN((i) => Math.min(steps.length - 1, i + 1)), 1500)
    return () => window.clearInterval(tick)
  }, [steps])
  return (
    <div role="status" aria-label={`${label}…`} className="flex w-fit max-w-[88%] items-center gap-2 rounded-2xl bg-surface-2 px-4 py-3 text-ink-2">
      <span aria-hidden="true" className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <i key={i} className="size-2 animate-pulse rounded-full bg-ink-2 motion-reduce:animate-none" style={{ animationDelay: `${i * 160}ms` }} />
        ))}
      </span>
      {steps && <span className="text-sm">{steps[n]}</span>}
    </div>
  )
}
