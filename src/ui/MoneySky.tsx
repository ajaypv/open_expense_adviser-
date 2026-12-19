import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { WeatherSky } from '../components/weather/WeatherSky'
import { hourAt, useLivePlace } from '../connect/livePlace'
import { MOCK_PLACE, skyAt, weatherFromCode } from '../connect/skyOfDay'
import { useHealthSky, useMoneySky } from './skyPref'
import { WeatherSheet, useSkyTap } from './WeatherSheet'
import { WEATHER_QUALITY, useWeatherQuality } from './weatherQuality'

/**
 * The weather sky behind the top of the Money screens, drawn like the one in Connect: part of the page, so it scrolls away, soft and light on the phone
 * (a little over half resolution, 24 frames a second, paused once out of sight). It uses the phone's real place and weather, looked up the same way as in
 * Connect (one rounded position, kept for 15 minutes, switched off by "Use my real location and weather" in Connect's You page). Until they are known it follows
 * the clock on a clear day.
 */
/** How long the Money sky stays up before it fades away and the page shows its own background. */
export const MONEY_SKY_MS = 30_000
/** How long the sky takes to melt away: slow enough to feel gentle, with a small lift as it goes. */
const FADE_MS = 1800
const fadeTime = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : FADE_MS)
// Once it has closed it stays closed until the app is opened again (for each half on its own), so moving between screens does not bring it back.
const skyClosed = { money: false, health: false }

export function MoneySky() {
  const on = useMoneySky()
  // The place is looked up only while the sky is on, so turning it off stops any location use from this screen.
  return on ? <Sky kind="money" closeAfterMs={MONEY_SKY_MS} /> : null
}

/** The same sky behind the top of the Health screens, with its own switch in Health's settings, and the same 30 seconds before it fades away. */
export function HealthSky() {
  const on = useHealthSky()
  return on ? <Sky kind="health" closeAfterMs={MONEY_SKY_MS} /> : null
}

function Sky({ kind, closeAfterMs }: { kind: 'money' | 'health'; closeAfterMs?: number }) {
  const state = useLivePlace()
  const live = state.enabled ? state.live : null
  const [now, setNow] = useState(() => new Date())
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    // The graphics program takes a moment to build: the page is drawn first and the sky fades in after.
    const t = window.setTimeout(() => setReady(true), 250)
    return () => {
      window.clearInterval(id)
      window.clearTimeout(t)
    }
  }, [])
  const hour = live ? hourAt(live.utcOffset, now) : now.getHours() + now.getMinutes() / 60
  const sun = useMemo(() => (live ? { sunrise: live.sunrise, sunset: live.sunset } : { sunrise: MOCK_PLACE.sunrise, sunset: MOCK_PLACE.sunset }), [live])
  const sky = useMemo(() => skyAt(hour, live ? weatherFromCode(live.code, live.cloud, live.rain) : 'clear', sun), [hour, live, sun])
  const q = WEATHER_QUALITY[useWeatherQuality()]
  const box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  // With a time to close after: fade out once it has been up that long, then take the sky (and its graphics) away.
  const [fading, setFading] = useState(false)
  const fadeMs = useMemo(fadeTime, [])
  const [gone, setGone] = useState(() => closeAfterMs !== undefined && skyClosed[kind])
  useEffect(() => {
    if (!ready || closeAfterMs === undefined || gone) return
    const fade = window.setTimeout(() => setFading(true), closeAfterMs)
    const end = window.setTimeout(() => {
      skyClosed[kind] = true
      setGone(true)
    }, closeAfterMs + fadeMs + 100)
    return () => {
      window.clearTimeout(fade)
      window.clearTimeout(end)
    }
  }, [ready, closeAfterMs, gone, fadeMs, kind])
  const show = useCallback(() => setOpen(true), [])
  useSkyTap(box, show, ready)
  if (!ready || gone) return null
  return (
    <>
    <div ref={box} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72"
      style={{
        opacity: fading ? 0 : 1,
        transform: fading ? 'translateY(-14px) scale(1.03)' : 'none',
        transformOrigin: 'top center',
        willChange: 'opacity, transform',
        transition: `opacity ${fadeMs}ms cubic-bezier(0.37, 0, 0.63, 1), transform ${fadeMs}ms cubic-bezier(0.37, 0, 0.63, 1)`,
      }}
    >
      <div className="h-full animate-[sky-in_0.6s_ease-out_both] overflow-hidden opacity-80 [mask-image:linear-gradient(black_40%,transparent)]">
        <WeatherSky condition={sky.condition} sun={sky.sun} grade={sky.grade} quality={q.quality} fps={q.fps} />
      </div>
    </div>
    <WeatherSheet open={open} onClose={() => setOpen(false)} sky={sky} live={live} hour={hour} />
    </>
  )
}
