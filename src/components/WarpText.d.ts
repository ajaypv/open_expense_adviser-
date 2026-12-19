import type { ComponentType, CSSProperties } from 'react'

/** Types for the React Bits WarpText component next to it (WarpText.jsx), which has none of its own. Text drawn on a WebGL canvas that bends around the pointer. */
export interface WarpTextProps {
  /** The words; a new line starts a new row. Also the accessible name. */
  text?: string
  /** Any CSS colour; `currentColor` follows the text colour of the page. */
  color?: string
  warpStrength?: number
  warpScale?: number
  speed?: number
  pointerInfluence?: number
  pointerStrength?: number
  refraction?: number
  chromatic?: number
  ripple?: boolean
  clickRipple?: boolean
  /** How much the effect drifts by itself when nobody is pointing, 0 to 1. */
  idleDrift?: number
  lens?: 'bulge' | 'pinch' | 'swirl'
  intro?: boolean
  fontSize?: number | string
  fontWeight?: number | string
  fontFamily?: string
  letterSpacing?: number | string
  lineHeight?: number | string
  className?: string
  style?: CSSProperties
}

declare const WarpText: ComponentType<WarpTextProps>
export default WarpText
