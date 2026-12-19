import type { ComponentType, CSSProperties } from 'react'

/** Types for the React Bits CrystalizedBall component next to it (CrystalizedBall.jsx), which has none of its own. */
export type CrystalizedBallPreset = 'plasma' | 'aurora' | 'nebula' | 'ember' | 'frost' | 'solar' | 'eclipse' | 'abyss'

export interface CrystalizedBallProps {
  /** A ready-made look; every other prop below overrides one part of it. */
  preset?: CrystalizedBallPreset
  /** The tint of the ball, any CSS colour. */
  color?: string
  theme?: 'dark' | 'light'
  /** How much of the box the ball fills, 0 to 1. */
  size?: number
  strands?: number
  crackle?: number
  flares?: number
  glow?: number
  sparks?: number
  particleCount?: number
  fill?: number
  motion?: 'rise' | 'fall' | 'drift' | 'orbit'
  particleShape?: 'square' | 'round'
  depth?: number
  sway?: number
  twinkle?: number
  haze?: number
  speed?: number
  dustSpeed?: number
  /** The ball answers a finger or pointer. */
  interactive?: boolean
  hoverStrength?: number
  intro?: boolean
  paused?: boolean
  className?: string
  style?: CSSProperties
}

declare const CrystalizedBall: ComponentType<CrystalizedBallProps>
export default CrystalizedBall
