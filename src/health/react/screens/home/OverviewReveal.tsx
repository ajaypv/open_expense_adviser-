import { useEffect, useRef, useState, type ReactNode } from 'react'

export function OverviewReveal({ children, stagger = false }: { children: ReactNode; stagger?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (seen || !el || typeof IntersectionObserver === 'undefined') return

    const threshold = 0.15
    const observer = new IntersectionObserver(
      ([entry]) => {
        // The pager can leave a slim edge in view even when Overview isn't open.
        if (!entry?.isIntersecting || entry.intersectionRatio < threshold) return
        setSeen(true)
        observer.disconnect()
      },
      { threshold },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [seen])

  return (
    <div ref={ref} data-overview-reveal={seen} data-overview-stagger={stagger || undefined}>
      {children}
    </div>
  )
}
