/**
 * What Heart, Sleep and Activity have in common. `ScreenFrame` wraps their cards (the time range switch that used to sit on top is gone:
 * the screens read what they need). `Stack` holds the cards that sit above the titled sections (the hero and the health monitor), a
 * little closer together than the sections are.
 */
import type { ReactNode } from 'react'

export function ScreenFrame({ children }: { children: ReactNode }) {
  return <>{children}</>
}

export function Stack({ children }: { children: ReactNode }) {
  // The kit's wide cards span two columns, so this is a two column grid with every child across both.
  return <div className="mt-4 grid grid-cols-2 gap-3 *:col-span-2 empty:hidden">{children}</div>
}
