import type { ComponentType } from 'react'

/** The weather widget's own condition icon (sun, cloud, rain, snow, storm, fog), 22 by 23. */
export const WeatherIcon: ComponentType<{ condition: 'sunny' | 'partly-cloudy' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog'; className?: string }>
