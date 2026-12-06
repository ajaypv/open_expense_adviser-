import type { CSSProperties } from 'react'
import './walker.css'

/** Seconds for one full stride (two steps) at `cadence` steps a minute, kept between a brisk jog and a slow stroll. */
export const strideSeconds = (cadence: number) => Math.min(1.8, Math.max(0.55, 120 / (cadence > 0 ? cadence : 100)))

/**
 * A figure that walks while `walking` is true, at the pace of `cadence` (steps a minute), and stands still when it is not. It is drawn with
 * SVG and moved with CSS, so it needs no animation file or library. For people who ask for less motion it stands still; the steps next to
 * it say the same thing in numbers.
 */
export function Walker({ walking, cadence, className = '' }: { walking: boolean; cadence: number; className?: string }) {
  const style = { '--cycle': `${strideSeconds(cadence).toFixed(2)}s` } as CSSProperties
  return (
    <svg
      role="img"
      aria-label={walking ? 'A figure walking' : 'A figure standing still'}
      viewBox="0 0 240 200"
      className={`walker ${walking ? 'is-walking' : ''} ${className}`}
      style={style}
    >
      <line className="ground" x1="-40" y1="190" x2="280" y2="190" strokeWidth="3" strokeLinecap="round" strokeDasharray="30 30" style={{ stroke: 'var(--line)' }} />
      <g className="body" fill="none" strokeLinecap="round">
        {/* the arm and leg behind */}
        <g className="limb upper-arm b" style={{ stroke: 'var(--h-activity)', opacity: 0.55 }} strokeWidth="9">
          <line x1="120" y1="78" x2="120" y2="104" />
          <g className="forearm">
            <line x1="120" y1="104" x2="120" y2="126" />
          </g>
        </g>
        <g className="limb thigh b" style={{ stroke: 'var(--ink-2)' }} strokeWidth="11">
          <line x1="120" y1="112" x2="120" y2="150" />
          <g className="shin b">
            <line x1="120" y1="150" x2="120" y2="187" />
          </g>
        </g>
        {/* the trunk and the head */}
        <g transform="rotate(4 120 112)">
          <line x1="120" y1="112" x2="120" y2="74" strokeWidth="16" style={{ stroke: 'var(--h-activity)' }} />
          <circle cx="122" cy="54" r="15" strokeWidth="0" style={{ fill: 'var(--ink)' }} />
        </g>
        {/* the leg and the arm in front */}
        <g className="limb thigh a" style={{ stroke: 'var(--ink)' }} strokeWidth="11">
          <line x1="120" y1="112" x2="120" y2="150" />
          <g className="shin a">
            <line x1="120" y1="150" x2="120" y2="187" />
          </g>
        </g>
        <g className="limb upper-arm a" style={{ stroke: 'var(--h-activity)' }} strokeWidth="9">
          <line x1="120" y1="78" x2="120" y2="104" />
          <g className="forearm">
            <line x1="120" y1="104" x2="120" y2="126" />
          </g>
        </g>
      </g>
    </svg>
  )
}
