import { useEffect, useMemo, useState } from 'react'
import { WeatherSky } from '../components/weather/WeatherSky'
import { hourAt, useLivePlace } from '../connect/livePlace'
import { MOCK_PLACE, skyAt, weatherFromCode } from '../connect/skyOfDay'
import { useHealthSky, useMoneySky } from './skyPref'

/**
 * The weather sky behind the top of the Money screens, drawn like the one in Connect: part of the page, so it scrolls away, soft and light on the phone
 * (a little over half resolution, 24 frames a second, paused once out of sight). It uses the phone's real place and weather, looked up the same way as in
 * Connect (one rounded position, kept for 20 minutes, switched off by "Use my real location and weather" in Connect's You page). Until they are known it follows
 * the clock on a clear day.
 */
export function MoneySky() {
  const on = useMoneySky()
  // The place is looked up only while the sky is on, so turning it off stops any location use from this screen.
  return on ? <Sky /> : null
}

/** The same sky behind the top of the Health screens, with its own switch in Health's settings. */
export function HealthSky() {
  const on = useHealthSky()
  return on ? <Sky /> : null
}

function Sky() {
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
  const sky = useMemo(() => skyAt(hour, live ? weatherFromCode(live.code) : 'clear', sun), [hour, live, sun])
  if (!ready) return null
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 animate-[sky-in_0.6s_ease-out_both] overflow-hidden opacity-80 [mask-image:linear-gradient(black_40%,transparent)]">
      <WeatherSky condition={sky.condition} sun={sky.sun} grade={sky.grade} quality={0.6} fps={24} />
    </div>
  )
}
