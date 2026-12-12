import type { ComponentType } from 'react'

/** The weather widget's animated WebGL sky (moving clouds, rain, snow...), with nothing else from the widget. */
export const WeatherSky: ComponentType<{
  condition?: 'sunny' | 'cloudy' | 'rain' | 'snow' | 'storm' | 'fog'
  /** Where the sun sits, as fractions of the width and height. */
  sun?: [number, number]
  appear?: boolean
  /** How many canvas pixels to draw per screen pixel (0.5 is a quarter of the work). Default: the screen's own density, up to 2. */
  quality?: number
  /** Frames a second at most. Default 30. */
  fps?: number
  /** Time-of-day colour grade: `tint` multiplies, `lift` adds. Pass a stable object. */
  grade?: { tint: [number, number, number]; lift: [number, number, number] }
  className?: string
}>
