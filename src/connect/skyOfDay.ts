/**
 * What the Connect sky looks like at a given hour: a colour grade and where the sun sits. For now the place is a mock (Bandra West, Mumbai)
 * with fixed December sunrise and sunset, so the sky can be tried out without asking for location.
 */
export const MOCK_PLACE = { name: 'Bandra West', lat: 19.0596, lon: 72.8295, sunrise: 6.9, sunset: 18.2 }

export type Grade = { tint: [number, number, number]; lift: [number, number, number] }
export interface SkyOfDay { label: string; sun: [number, number]; grade: Grade; condition: 'sunny' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog' }

const g = (tint: [number, number, number], lift: [number, number, number] = [0, 0, 0]): Grade => ({ tint, lift })

/** Keyframes by hour: [hour, sun x, sun y, grade]. The sun is below the top edge (y > 1) or above it (y < 0) when it is not up. */
const KEYS: { h: number; sun: [number, number]; grade: Grade; label: string }[] = [
  { h: 0, sun: [0.5, -0.6], grade: g([0.2, 0.26, 0.5], [0.0, 0.01, 0.04]), label: 'Night' },
  { h: 5, sun: [0.1, -0.5], grade: g([0.3, 0.34, 0.6], [0.02, 0.01, 0.05]), label: 'Before dawn' },
  { h: 6.9, sun: [0.15, 0.3], grade: g([1.0, 0.82, 0.78], [0.1, 0.04, 0.0]), label: 'Sunrise' },
  { h: 9, sun: [0.3, 0.2], grade: g([1.0, 0.97, 0.9], [0.03, 0.02, 0.0]), label: 'Morning' },
  { h: 12.5, sun: [0.58, 0.14], grade: g([1, 1, 1]), label: 'Midday' },
  { h: 16, sun: [0.78, 0.2], grade: g([1.0, 0.95, 0.86], [0.03, 0.01, 0.0]), label: 'Afternoon' },
  { h: 18.2, sun: [0.88, 0.32], grade: g([1.0, 0.7, 0.6], [0.14, 0.04, 0.0]), label: 'Sunset' },
  { h: 19.5, sun: [0.95, 0.6], grade: g([0.45, 0.4, 0.62], [0.03, 0.0, 0.05]), label: 'Dusk' },
  { h: 21, sun: [0.5, -0.6], grade: g([0.22, 0.27, 0.52], [0.0, 0.01, 0.04]), label: 'Night' },
  { h: 24, sun: [0.5, -0.6], grade: g([0.2, 0.26, 0.5], [0.0, 0.01, 0.04]), label: 'Night' },
]

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mix3 = (a: number[], b: number[], t: number) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)] as [number, number, number]

/** `hour` is a local time as a decimal (13.5 is 1:30 pm). Blends between the neighbouring keyframes so the sky drifts rather than jumps. */
/** `drizzle` is light rain (the widget's rain sky); `rain` is heavy rain or thunder (its storm sky). */
export type Weather = 'clear' | 'cloudy' | 'drizzle' | 'rain' | 'snow' | 'fog'

export const PREVIEW_WEATHER: { id: Exclude<Weather, 'clear'>; label: string }[] = [
  { id: 'cloudy', label: 'Cloudy' },
  { id: 'drizzle', label: 'Drizzle' },
  { id: 'rain', label: 'Rain' },
  { id: 'snow', label: 'Snow' },
  { id: 'fog', label: 'Fog' },
]

const SKY_FOR: Record<Exclude<Weather, 'clear'>, SkyOfDay['condition']> = { cloudy: 'cloudy', drizzle: 'rain', rain: 'storm', snow: 'snow', fog: 'fog' }

/**
 * `sun` is when the sun really rises and sets where the person is (decimal hours). The keyframes above are written for 6:54 and 18:12, so the
 * clock is stretched or squeezed to put real sunrise and sunset on those marks; with no `sun`, the clock is used as it is.
 */
export function skyAt(hour: number, weather: Weather = 'clear', sun?: { sunrise: number; sunset: number }): SkyOfDay {
  let h = ((hour % 24) + 24) % 24
  if (sun && sun.sunset > sun.sunrise) {
    const noon = (sun.sunrise + sun.sunset) / 2
    const from = [0, sun.sunrise, noon, sun.sunset, 24]
    const to = [0, 6.9, 12.55, 18.2, 24]
    let k = from.findIndex((x) => x > h)
    if (k < 1) k = 1
    h = to[k - 1] + ((h - from[k - 1]) / (from[k] - from[k - 1])) * (to[k] - to[k - 1])
  }
  let i = KEYS.findIndex((k) => k.h > h)
  if (i < 1) i = 1
  const a = KEYS[i - 1]
  const b = KEYS[i]
  const t = (h - a.h) / (b.h - a.h)
  return {
    label: t < 0.5 ? a.label : b.label,
    // The sun is only drawn while it is up; at night the clouds take over.
    // Rain of any kind uses the widget's storm sky, day or night; the time-of-day grade still tints it.
    condition: weather !== 'clear' ? SKY_FOR[weather] : h >= 6 && h < 19.3 ? 'sunny' : 'cloudy',
    sun: [mix(a.sun[0], b.sun[0], t), mix(a.sun[1], b.sun[1], t)],
    grade: { tint: mix3(a.grade.tint, b.grade.tint, t), lift: mix3(a.grade.lift, b.grade.lift, t) },
  }
}

export const PREVIEW_HOURS: { label: string; hour: number }[] = [
  { label: 'Night', hour: 2 },
  { label: 'Sunrise', hour: 6.9 },
  { label: 'Morning', hour: 9 },
  { label: 'Noon', hour: 12.5 },
  { label: 'Sunset', hour: 18.2 },
  { label: 'Dusk', hour: 19.5 },
]

/** Mock numbers for the one-day weather chip: a temperature that follows the hour, and the day's high and low. Real values come later. */
export function mockTemps(hour: number, weather: Weather): { now: number; high: number; low: number } {
  const cool = weather === 'snow' ? -9 : weather === 'rain' || weather === 'drizzle' ? -5 : weather === 'fog' ? -4 : 0
  const high = 31 + cool
  const low = 23 + cool
  const wave = (Math.cos(((hour - 14.5) / 24) * Math.PI * 2) + 1) / 2
  return { now: Math.round(low + (high - low) * wave), high, low }
}

/**
 * What Open-Meteo's weather code means for the sky: 'clear' is "nothing special", which the sky turns into sun by day and cloud by night.
 * The cloud cover (percent) and the rain measured in the last quarter hour correct the forecast's own code: a "mainly clear" code under a sky that is
 * 80% cloud is cloudy, and rain that is really falling is drawn as rain whatever the code says. Slight rain is the light sky; moderate rain and worse,
 * and thunder, are the storm sky.
 */
export function weatherFromCode(code: number, cloud?: number, rain?: number): Weather {
  if (code === 45 || code === 48) return 'fog'
  if (code >= 95) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if ((code >= 51 && code <= 57) || code === 61 || code === 80) return 'drizzle'
  if (code >= 61 && code <= 82) return 'rain'
  if (rain !== undefined && rain >= 0.1) return rain >= 2.5 ? 'rain' : 'drizzle'
  if (code === 3) return 'cloudy'
  if (cloud !== undefined && ((code === 2 && cloud >= 60) || cloud >= 80)) return 'cloudy'
  return 'clear'
}

/** The words for a weather code, as a weather app would say them. */
export function describeCode(code: number): string {
  const t: Record<number, string> = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail' }
  return t[code] ?? 'Weather'
}
