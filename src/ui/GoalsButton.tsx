import { useEffect, useState } from 'react'
import type { Goal } from '../db/schema'
import { goalsTotals } from '../insights/goals'
import { Icon } from './Icon'

// The glow is there to say "goals live here". Once it has played it has done its job, so it plays once
// each time the app is opened, not every time the person comes back to Home.
let glowed = false

/** For tests: forget that the glow has played, as if the app had just been opened. */
export function resetGoalGlow() {
  glowed = false
}

/**
 * Goals at the top of a screen: a round button with a flag, the same size and look as Reels and Settings beside it. It opens the goals page.
 * How many goals there are and how much is saved is said in words for a screen reader, not drawn on the icon.
 */
export function GoalsButton({ goals, onClick }: { goals: Goal[]; onClick: () => void }) {
  // Read before the first paint, and marked as played only after it, so a redraw can't restart it.
  const [glow] = useState(() => !glowed)
  useEffect(() => {
    glowed = true
  }, [])

  const totals = goalsTotals(goals)
  const percent = totals.targetMinor > 0 ? Math.round((totals.savedMinor / totals.targetMinor) * 100) : 0
  const label =
    totals.count === 0
      ? 'Goals. None yet'
      : `Goals. ${totals.count} ${totals.count === 1 ? 'goal' : 'goals'}, ${percent}% saved${totals.reachedCount > 0 ? `, ${totals.reachedCount} reached` : ''}`

  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-label={label}
      className={`${glow ? 'goal-glow ' : ''}flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 [@media(hover:hover)]:hover:bg-surface-2`}
    >
      <Icon name="flag" size={20} />
    </button>
  )
}
