/**
 * What Heart, Sleep and Activity have in common: the range switch on top, then the cards. `Stack` holds the cards that sit above the
 * titled sections (the hero and the health monitor), a little closer together than the sections are.
 */
import type { ReactNode } from 'react'
import { RangeSwitch } from './RangeSwitch'

export function ScreenFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <RangeSwitch />
      {children}
    </>
  )
}

export function Stack({ children }: { children: ReactNode }) {
  // The kit's wide cards span two columns, so this is a two column grid with every child across both.
  return <div className="mt-4 grid grid-cols-2 gap-3 *:col-span-2 empty:hidden">{children}</div>
}
