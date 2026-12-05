import type { ComponentType, HTMLAttributes } from 'react'

/** Types for the React Bits Cubes component next to it (Cubes.jsx), which has none of its own. `columns`, `rows`, `cells` and `onCellClick` are additions. */
export interface CubeCell {
  /** The colour of this cube's face, any CSS colour. Without it the cube keeps `faceColor`. */
  color?: string
  /** How much of `color` is mixed in, 0 to 1 (1 when left out). */
  mix?: number
  /** The size of the cube against the others, 0 to 1 (1 when left out). */
  size?: number
  /** Not drawn at all (a day that is not in the month). */
  hidden?: boolean
}

export interface CubesProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  gridSize?: number
  /** Cubes across and down, when the grid is not square. Both default to `gridSize`. */
  columns?: number
  rows?: number
  /** One entry for each cube, left to right and top to bottom (null or undefined for a plain cube). */
  cells?: (CubeCell | null | undefined)[]
  /** A cube was tapped: its index in `cells`. */
  onCellClick?: (index: number) => void
  gap?: number
  faceColor?: string
  edgeColor?: string
  edgeWidth?: number
  edgeStyle?: 'solid' | 'dashed' | 'dotted' | 'none'
  faceOpacity?: number
  shading?: number
  maxAngle?: number
  radius?: number
  speed?: number
  bounce?: number
  brush?: number
  perspective?: number
  autoAnimate?: boolean
  rippleOnClick?: boolean
  rippleColor?: string
  rippleSpeed?: number
  intro?: boolean
  paused?: boolean
  dpr?: number
  className?: string
}

export const Cubes: ComponentType<CubesProps>
export default Cubes
