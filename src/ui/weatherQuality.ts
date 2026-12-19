import { useSyncExternalStore } from 'react'

/**
 * How the moving weather sky is drawn, one choice for every place it shows (Money, Health, Connect and the full-screen weather). Low is the
 * gentlest on the phone and is what everyone starts with; Medium and High spend more of a better phone's power on a sharper, smoother sky.
 * `quality` is canvas pixels per screen pixel (0 is the screen's own density, up to 2) and `fps` the most frames a second.
 */
export type WeatherQuality = 'low' | 'medium' | 'high'

export const WEATHER_QUALITY: Record<WeatherQuality, { label: string; detail: string; quality: number; fps: number; sheetQuality: number; sheetFps: number }> = {
  low: { label: 'Low', detail: 'Easy on the battery and the phone. Softer, 24 frames a second.', quality: 0.6, fps: 24, sheetQuality: 0.85, sheetFps: 30 },
  medium: { label: 'Medium', detail: 'Sharper and smoother, 30 frames a second.', quality: 1, fps: 30, sheetQuality: 1, sheetFps: 45 },
  high: { label: 'High', detail: 'Full sharpness of the screen, up to 60 frames a second. Uses the most power.', quality: 0, fps: 60, sheetQuality: 0, sheetFps: 60 },
}

const KEY = 'weather.quality'
const read = (): WeatherQuality => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'medium' || v === 'high' ? v : 'low'
  } catch {
    return 'low'
  }
}
let current = read()
const listeners = new Set<() => void>()

export function setWeatherQuality(next: WeatherQuality) {
  current = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* storage blocked: the choice lasts until the app is closed */
  }
  listeners.forEach((l) => l())
}

export const useWeatherQuality = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
    () => current,
  )
