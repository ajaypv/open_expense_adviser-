import type { CSSProperties, MouseEvent, ReactNode } from 'react'

export interface SwipeAction {
  id: string
  label: string
  icon?: ReactNode
  color?: string
  /** An action that also takes the row away (the main one always does). */
  dismiss?: boolean
  onSelect?: () => void
}

export interface SwipeRowProps {
  children?: ReactNode
  /** The first is the main one: a long swipe past the end performs it and the row folds away. */
  actions?: SwipeAction[]
  actionColor?: string
  drawerColor?: string
  rowColor?: string
  textColor?: string
  height?: number
  radius?: number
  actionWidth?: number
  direction?: 'left' | 'right'
  snapBounce?: number
  resistance?: number
  collapseMs?: number
  commitAt?: number
  fullSwipe?: boolean
  disabled?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onAction?: (action: SwipeAction) => void
  /** The main action went through and the row has folded away: remove the thing here. */
  onCommit?: (action: SwipeAction) => void
  /** The row was tapped (not dragged). */
  onPress?: (event: MouseEvent) => void
  closeOnAction?: boolean
  haptic?: boolean
  label?: string
  className?: string
  style?: CSSProperties
}

export default function SwipeRow(props: SwipeRowProps): JSX.Element
