import type { ComponentType, CSSProperties } from 'react'

/** Types for the React Bits Strands component next to it (Strands.jsx), which has none of its own. */
export interface StrandsProps {
  /** Up to 8 CSS colours the strands blend through. */
  colors?: string[]
  /** How many strands. */
  count?: number
  speed?: number
  amplitude?: number
  waviness?: number
  thickness?: number
  glow?: number
  taper?: number
  spread?: number
  hueShift?: number
  intensity?: number
  saturation?: number
  opacity?: number
  scale?: number
  /** Draw the strands behind a glass lens. */
  glass?: boolean
  refraction?: number
  dispersion?: number
  glassSize?: number
  rim?: number
  /** How lively the motion is when it is not driven by `level`, 0 to 1. */
  energy?: number
  /** Move as if a voice were being heard. */
  listening?: boolean
  /** A level from 0 to 1 that drives the motion (a microphone volume, say). */
  level?: number
  /** Follow the pointer. */
  interactive?: boolean
  /** A pulse when it is tapped. */
  clickPulse?: boolean
  /** Play the opening animation. */
  intro?: boolean
  /** Tuned for a light background. */
  lightMode?: boolean
  maxDevicePixelRatio?: number
  className?: string
  style?: CSSProperties
}

declare const Strands: ComponentType<StrandsProps>
export default Strands
