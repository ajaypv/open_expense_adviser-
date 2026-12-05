import type { CSSProperties, ReactElement, ReactNode } from 'react'

export interface CarouselItem {
  id?: string | number
  title?: ReactNode
  description?: ReactNode
  icon?: ReactNode
  image?: string
  alt?: string
}

export interface CarouselProps {
  items?: (CarouselItem | ReactElement | string)[]
  baseWidth?: number | string
  aspectRatio?: number
  peek?: number
  gap?: number
  radius?: number
  frame?: boolean
  effect?: 'tilt' | 'slide' | 'scale' | 'fade' | 'cube'
  indicator?: 'dots' | 'bars' | 'counter' | 'none'
  arrows?: boolean
  autoplay?: boolean
  autoplayDelay?: number
  pauseOnHover?: boolean
  loop?: boolean
  draggable?: boolean
  round?: boolean
  initialIndex?: number
  index?: number
  height?: number
  label?: string
  theme?: 'dark' | 'light'
  fade?: boolean
  onChange?: (index: number) => void
  className?: string
  style?: CSSProperties
}

declare const Carousel: (props: CarouselProps) => ReactElement
export default Carousel
