import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cleanSankey, layoutSankey } from '../components/charts/sankey-chart/model'
import type { FlowLink, FlowNode } from '../insights/cashFlow'

/** Room above the top row and below the bottom row, for their names. */
const TOP = 72
const BOTTOM = 104
const NODE = 14
const GAP = 8
const CHAR = 6.6

interface Props {
  nodes: FlowNode[]
  links: FlowLink[]
  formatValue: (minor: number) => string
  label: string
  /** The whole height of the picture, names included. */
  height?: number
}

const fit = (text: string, room: number) => {
  const chars = Math.floor(room / CHAR)
  if (chars >= text.length) return text
  if (chars < 4) return null
  return `${text.slice(0, chars - 1).trimEnd()}…`
}

/**
 * The same flow as the sideways chart, running down the page: what comes in at the top, the money in the middle, where it went at the bottom.
 * The layout is the chart's own (`layoutSankey`, with its room rules), worked out across the page's length and then turned a quarter so
 * the columns become rows. Names run along the bars: top row above them, the rest below, turned to read downward when the bar is narrow.
 * Tap a block or a band for its amount. Drawn still (no animation), in the app's colours.
 */
export function VerticalFlow({ nodes, links, formatValue, label, height = 600 }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<string | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWidth(Math.round(el.getBoundingClientRect().width))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const data = useMemo(() => cleanSankey(nodes, links), [nodes, links])
  const length = height - TOP - BOTTOM
  const lay = useMemo(() => (width > 0 ? layoutSankey(data, { width: length, height: width, nodeWidth: NODE, nodePadding: 14, colors: [] }) : null), [data, width, length])

  const placed = lay?.nodes ?? []
  const rows = lay?.columns ?? 0
  const gid = useRef(`vf${Math.random().toString(36).slice(2, 7)}`).current
  const lit = useMemo(() => {
    if (!active) return null
    const ids = new Set<string>([active])
    for (const l of lay?.links ?? []) {
      if (l.id === active) {
        ids.add(l.source.id)
        ids.add(l.target.id)
      } else if (l.source.id === active || l.target.id === active) {
        ids.add(l.id)
        ids.add(l.source.id)
        ids.add(l.target.id)
      }
    }
    return ids
  }, [active, lay])

  const say = (() => {
    if (!active || !lay) return ''
    const n = lay.nodes.find((x) => x.id === active)
    if (n) return `${n.description ?? n.label}: ${formatValue(n.value)}`
    const l = lay.links.find((x) => x.id === active)
    return l ? `${l.source.description ?? l.source.label} to ${l.target.description ?? l.target.label}: ${formatValue(l.value)}` : ''
  })()

  return (
    <div>
      <div ref={box} className="w-full" style={{ height }}>
        {lay && width > 0 && (
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="overflow-visible" onClick={() => setActive(null)}>
            <defs>
              {lay.links.map((l, i) => (
                <linearGradient key={l.id} id={`${gid}-${i}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP + l.x0} y2={TOP + l.x1}>
                  <stop offset="0%" stopColor={l.source.color} />
                  <stop offset="100%" stopColor={l.target.color} />
                </linearGradient>
              ))}
            </defs>
            <g fill="none">
              {lay.links.map((l, i) => {
                const xm = TOP + (l.x0 + l.x1) / 2
                const d = `M ${l.y0} ${TOP + l.x0} C ${l.y0} ${xm} ${l.y1} ${xm} ${l.y1} ${TOP + l.x1}`
                return (
                  <g key={l.id}>
                    <path d={d} stroke={`url(#${gid}-${i})`} strokeWidth={Math.max(1, l.width)} opacity={lit ? (lit.has(l.id) ? 0.6 : 0.08) : 0.32} pointerEvents="none" />
                    <path
                      d={d}
                      stroke="transparent"
                      strokeWidth={Math.max(10, l.width)}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation()
                        setActive(l.id === active ? null : l.id)
                      }}
                    />
                  </g>
                )
              })}
            </g>
            <g>
              {placed.map((n) => (
                <rect
                  key={n.id}
                  x={n.y0}
                  y={TOP + n.x0}
                  width={Math.max(1, n.y1 - n.y0)}
                  height={NODE}
                  rx={2}
                  fill={n.color}
                  opacity={lit ? (lit.has(n.id) ? 1 : 0.3) : 1}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation()
                    setActive(n.id === active ? null : n.id)
                  }}
                />
              ))}
            </g>
            <g className="text-xs" pointerEvents="none">
              {placed.map((n) => {
                if (n.hideLabel) return null
                const cross = n.y1 - n.y0
                const xc = (n.y0 + n.y1) / 2
                const first = n.depth === 0
                const lastRow = rows > 1 && n.depth === rows - 1
                const value = formatValue(n.value)
                const opacity = lit ? (lit.has(n.id) ? 1 : 0.35) : 1
                const cls = 'fill-foreground stroke-background [paint-order:stroke]'
                if (cross >= 92) {
                  // A wide bar: the name sits across, centred, on two lines.
                  const text = fit(n.label, cross)
                  if (!text) return null
                  const y1 = first ? TOP + n.x0 - 22 : TOP + n.x1 + 16
                  return (
                    <text key={n.id} textAnchor="middle" strokeWidth={3} strokeLinejoin="round" className={cls} opacity={opacity}>
                      <tspan x={xc} y={y1} className="font-medium">{text}</tspan>
                      <tspan x={xc} y={y1 + 14} className="fill-muted-foreground tabular-nums">{value}</tspan>
                    </text>
                  )
                }
                // A narrow bar: the name is turned to read downward, up from the bar for the top row and down from it for the rest.
                const room = first ? TOP - GAP - 6 : lastRow ? BOTTOM - GAP - 6 : (length - NODE) / Math.max(1, rows - 1) - NODE - GAP * 2
                const text = fit(n.label, room)
                if (!text) return null
                const y = first ? TOP + n.x0 - GAP : TOP + n.x1 + GAP
                return (
                  <text key={n.id} transform={`translate(${xc} ${y}) rotate(90)`} textAnchor={first ? 'end' : 'start'} dominantBaseline="middle" strokeWidth={3} strokeLinejoin="round" className={cls} opacity={opacity}>
                    <tspan x={0} dy="-0.6em" className="font-medium">{text}</tspan>
                    {room >= value.length * CHAR && (
                      <tspan x={0} dy="1.2em" className="fill-muted-foreground tabular-nums">{value}</tspan>
                    )}
                  </text>
                )
              })}
            </g>
          </svg>
        )}
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-center text-sm text-ink-2">
        {say || 'Tap a block or a band for its amount.'}
      </p>
    </div>
  )
}
