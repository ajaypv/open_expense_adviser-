import type { ComponentType, HTMLAttributes, RefObject } from 'react'

/** Types for the React Bits LaserFlow component next to it (LaserFlow.jsx), which has none of its own. */
export interface LaserFlowProps extends Omit<HTMLAttributes<HTMLDivElement>, 'color'> {
  /** The element the beam lands on; the light spills over its top edge and round its corners. */
  surfaceRef?: RefObject<HTMLElement | null>
  /** Where the beam is across the box, 0 to 1. */
  beamPosition?: number
  /** Where the surface is down the box, 0 to 1, when there is no `surfaceRef`. */
  surfaceLevel?: number
  color?: string
  intensity?: number
  beamWidth?: number
  flare?: number
  spread?: number
  spill?: number
  fog?: number
  dust?: number
  streaks?: number
  dots?: number
  pulse?: number
  speed?: number
  seed?: number
  mouseInteraction?: boolean
  revealImage?: string
  revealRadius?: number
  revealOpacity?: number
  intro?: boolean
  theme?: 'dark' | 'light'
  paused?: boolean
  dpr?: number
}

export const LaserFlow: ComponentType<LaserFlowProps>
export default LaserFlow
