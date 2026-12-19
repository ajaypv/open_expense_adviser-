import { useEffect, useRef, useState } from 'react'
import { animate } from 'motion/react'

/** A number that counts from the old value to the new one when it changes, and just shows itself the first time. */
export function CountTo({ value, className, format = (n: number) => Math.round(n).toLocaleString() }: { value: number; className?: string; format?: (n: number) => string }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const controls = animate(from.current, value, {
      duration: 0.6,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (v) => setShown(v),
      onComplete: () => {
        from.current = value
      },
    })
    return () => {
      from.current = value
      controls.stop()
    }
  }, [value])
  return <span className={className}>{format(shown)}</span>
}
