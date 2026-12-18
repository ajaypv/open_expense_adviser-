"use client";
// beui.dev/components/motion/number/animated

import { animate, useInView, useReducedMotion, type Easing } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { EASE_OUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

export interface AnimatedNumberProps {
  /** Number to count to. Changes count from the last shown value. */
  value: number;
  /** Length of each count, in seconds. Default: 1.2 */
  duration?: number;
  /** Count curve; use linear when synchronizing a gauge sweep. */
  ease?: Easing;
  /** Formats each frame's number. Defaults to a rounded, locale-grouped integer. */
  format?: (n: number) => string;
  /** Classes merged onto the root element. */
  className?: string;
  /** Wait until the number scrolls into view before counting. Default: true */
  startOnView?: boolean;
}

export function AnimatedNumber({
  value,
  duration = 1.2,
  ease = EASE_OUT,
  format = (n) => Math.round(n).toLocaleString(),
  className,
  startOnView = true,
}: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);
  const active = !startOnView || inView;

  useEffect(() => {
    if (!active) return;
    if (reduce) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }
    const controls = animate(fromRef.current, value, {
      duration,
      ease,
      onUpdate: (v) => {
        fromRef.current = v;
        setDisplay(v);
      },
    });
    return () => controls.stop();
  }, [value, duration, ease, active, reduce]);

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {format(display)}
    </span>
  );
}
