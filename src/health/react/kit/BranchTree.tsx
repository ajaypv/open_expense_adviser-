import type { CSSProperties, ReactNode } from 'react'
import { HealthIcon } from '../../ui/HealthIcon'
import './branchTree.css'

/**
 * A folding tree in the style of React Bits' Branched Menu: a rail down the left, a trunk in each open group and a curved branch to each
 * entry. Used for the day's plan on the Next page. Each group is a button that opens and shuts it; the entry marked live has its branch
 * drawn in the accent colour (and a bar on the rail beside its group).
 */
export function BranchTree({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="bt">
      {children}
    </div>
  )
}

export function BranchGroup({
  id,
  label,
  count,
  open,
  live,
  onToggle,
  children,
}: {
  id: string
  label: string
  count?: number
  open: boolean
  /** The live entry is in this group: a bar on the rail shows it while the group is open. */
  live?: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section className="bt-section" data-open={open ? '' : undefined}>
      <button type="button" className="bt-head" aria-expanded={open} aria-controls={id} data-live={live && open ? '' : undefined} onClick={onToggle}>
        {label}
        {count !== undefined && <span className="bt-count">{count}</span>}
        <span aria-hidden="true" className="bt-chev">
          <HealthIcon name="chevron" size={16} />
        </span>
      </button>
      <div id={id} className="bt-body" inert={!open}>
        <div className="bt-fold">{children}</div>
      </div>
    </section>
  )
}

/** The list inside a group, so a screen reader hears it as one. */
export function BranchList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ol aria-label={label} className="bt-list">
      {children}
    </ol>
  )
}

/**
 * One entry of a group. `tone` colours its branch and icon (green for done, amber for missed); `live` draws the branch over. The elbow meets
 * the first line (36px tall) at its middle, whatever is under it.
 */
export function BranchRow({ live, focus, last, tone, hue, children }: { live?: boolean; /** The entry that is in the middle of the screen as the page is scrolled: its line is lit in its own colour. */ focus?: boolean; last?: boolean; tone?: 'good' | 'watch'; hue?: string; children: ReactNode }) {
  return (
    <div className="bt-row" data-live={live || focus ? '' : undefined} data-focus={focus ? '' : undefined} data-last={last ? '' : undefined} data-tone={tone} style={hue ? ({ '--bt-hue': hue } as CSSProperties) : undefined}>
      <span aria-hidden="true" className="bt-trunk" />
      <svg aria-hidden="true" className="bt-branch" width={40} height={20}>
        <path className="bt-base" d="M 14 8 A 10 10 0 0 0 24 18 H 32" />
        <path className="bt-reach" d="M 14 0 V 8 A 10 10 0 0 0 24 18 H 32" />
      </svg>
      {children}
    </div>
  )
}
