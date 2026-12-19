import { useEffect, useSyncExternalStore } from 'react'
import { getPlace } from '../data/location'
import { MOCK_PLACE } from './skyOfDay'

/**
 * Where the person really is, and the weather and daylight there, for the Connect sky and map. The device is asked for its position once, an
 * older fix is fine, and the position is rounded to about a kilometre before it goes anywhere: it is sent to Open-Meteo for the forecast and to
 * BigDataCloud for the name of the area, and to nobody else. The last answer is kept for 15 minutes so opening Connect again does not ask again.
 * Off, or when the position is refused, the page uses its sample place (Bandra West).
 */
export interface LivePlace {
  lat: number
  lon: number
  name: string
  /** Open-Meteo weather code and the temperatures, in degrees Celsius. */
  code: number
  temp: number
  high: number
  low: number
  /** Sunrise and sunset there, as decimal local hours. */
  sunrise: number
  sunset: number
  /** Seconds the place is ahead of UTC, so its clock can be told from the phone's. */
  utcOffset: number
  /** What it is measured to be right now (older saved answers do not have these): cloud cover %, rain in the last quarter hour in mm, wind in km/h, humidity %, and the temperature it feels like. */
  cloud?: number
  rain?: number
  wind?: number
  humidity?: number
  feels?: number
  at: number
}

export type LiveStatus = 'off' | 'locating' | 'ready' | 'denied' | 'offline'
interface State {
  enabled: boolean
  status: LiveStatus
  live: LivePlace | null
}

const KEY = 'connect.livePlace'
const ON = 'connect.liveSky'
/** Open-Meteo renews its "now" every 15 minutes, so asking more often would only repeat the last answer. */
const FRESH_MS = 15 * 60_000

const load = (): LivePlace | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LivePlace | null
    return v && typeof v.lat === 'number' && Date.now() - v.at < 24 * 3_600_000 ? v : null
  } catch {
    return null
  }
}
const enabledNow = () => {
  try {
    return localStorage.getItem(ON) !== '0'
  } catch {
    return true
  }
}

let state: State = { enabled: enabledNow(), status: 'off', live: load() }
const listeners = new Set<() => void>()
const set = (next: Partial<State>) => {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

const hours = (iso: string) => {
  const [h, m] = iso.split('T')[1].split(':')
  return Number(h) + Number(m) / 60
}
const km1 = (n: number) => Math.round(n * 100) / 100

async function fetchLive(lat: number, lon: number): Promise<LivePlace> {
  const q = new URLSearchParams({
    latitude: String(km1(lat)),
    longitude: String(km1(lon)),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,cloud_cover,precipitation,wind_speed_10m',
    daily: 'temperature_2m_max,temperature_2m_min,sunrise,sunset',
    timezone: 'auto',
    forecast_days: '1',
  })
  const [w, g] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?${q}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error('weather')))),
    fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${km1(lat)}&longitude=${km1(lon)}&localityLanguage=en`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ])
  const name = (g?.locality || g?.city || g?.principalSubdivision || '').toString().trim()
  return {
    lat,
    lon,
    name: name || 'Your area',
    code: w.current.weather_code,
    temp: Math.round(w.current.temperature_2m),
    high: Math.round(w.daily.temperature_2m_max[0]),
    low: Math.round(w.daily.temperature_2m_min[0]),
    sunrise: hours(w.daily.sunrise[0]),
    sunset: hours(w.daily.sunset[0]),
    utcOffset: w.utc_offset_seconds ?? 0,
    cloud: w.current.cloud_cover,
    rain: w.current.precipitation,
    wind: Math.round(w.current.wind_speed_10m),
    humidity: w.current.relative_humidity_2m,
    feels: Math.round(w.current.apparent_temperature),
    at: Date.now(),
  }
}

let inflight = false
/** Look up the place and weather now (unless a fresh answer is already kept). */
export async function refreshLive(force = false): Promise<void> {
  if (!state.enabled || inflight) return
  if (!force && state.live && Date.now() - state.live.at < FRESH_MS) {
    if (state.status !== 'ready') set({ status: 'ready' })
    return
  }
  inflight = true
  set({ status: state.live ? 'ready' : 'locating' })
  try {
    // An older fix is fine here: the weather does not change in a few hundred metres.
    const p = await getPlace(10_000, 10 * 60_000)
    if (!p.ok) {
      set({ status: p.reason === 'denied' ? 'denied' : state.live ? 'ready' : 'offline' })
      return
    }
    const live = await fetchLive(p.place.lat, p.place.lon)
    try {
      localStorage.setItem(KEY, JSON.stringify(live))
    } catch {
      /* private mode: kept only until Connect closes */
    }
    set({ live, status: 'ready' })
  } catch {
    set({ status: state.live ? 'ready' : 'offline' })
  } finally {
    inflight = false
  }
}

export function setLiveEnabled(on: boolean) {
  try {
    localStorage.setItem(ON, on ? '1' : '0')
  } catch {
    /* the choice lasts until Connect closes */
  }
  set({ enabled: on, status: on ? 'locating' : 'off' })
  if (on) void refreshLive(true)
}

/** The same state without starting a lookup, for places that only need to read it. */
export function useLiveState() {
  return useSyncExternalStore(subscribe, () => state, () => state)
}

/** Connect's real place and weather. Looks it up when Connect opens and again every 15 minutes while it stays open. */
export function useLivePlace() {
  const s = useSyncExternalStore(subscribe, () => state, () => state)
  useEffect(() => {
    void refreshLive()
    const id = setInterval(() => void refreshLive(), FRESH_MS)
    // Back in front after a while (a webview's timers sleep in the background): look again at once if the answer has gone stale.
    const back = () => {
      if (!document.hidden) void refreshLive()
    }
    document.addEventListener('visibilitychange', back)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', back)
    }
  }, [])
  return s
}

/** Where "you" are on the map: the real position when it is on and known, otherwise the sample place. [longitude, latitude]. */
export function homeOf(s: State): [number, number] {
  return s.enabled && s.live ? [s.live.lon, s.live.lat] : [MOCK_PLACE.lon, MOCK_PLACE.lat]
}

/** The hour of day at the place (decimal), from the clock of the place, not the phone. */
export function hourAt(utcOffset: number | undefined, now = new Date()): number {
  if (utcOffset === undefined) return now.getHours() + now.getMinutes() / 60
  const t = new Date(now.getTime() + utcOffset * 1000)
  return t.getUTCHours() + t.getUTCMinutes() / 60
}
