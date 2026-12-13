import { useCallback, useEffect, useMemo, useState } from 'react'
import { WeatherIcon } from '../components/weather/WeatherIcon'
import { hourAt, useLivePlace } from '../connect/livePlace'
import { MOCK_PLACE, skyAt, weatherFromCode } from '../connect/skyOfDay'
import { WeatherSheet } from './WeatherSheet'

/** The place, the weather there and the time, from the one real lookup every screen shares. Nothing until the place is known. */
export function useLiveSky() {
  const state = useLivePlace()
  const live = state.enabled ? state.live : null
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  const hour = live ? hourAt(live.utcOffset, now) : now.getHours() + now.getMinutes() / 60
  const sun = useMemo(() => (live ? { sunrise: live.sunrise, sunset: live.sunset } : { sunrise: MOCK_PLACE.sunrise, sunset: MOCK_PLACE.sunset }), [live])
  const sky = useMemo(() => skyAt(hour, live ? weatherFromCode(live.code, live.cloud, live.rain) : 'clear', sun), [hour, live, sun])
  return { live, hour, sky }
}

/**
 * The weather where you are as a small pill (its icon and the temperature), as in Connect's Near you, beside a screen's title or date. Tapping it opens the
 * weather full screen. `on` is whether this half of the app wants the weather at all (its switch in Settings), so a half that has it turned off
 * never looks the place up for this.
 */
export function PlaceChip({ on, className = '' }: { on: boolean; className?: string }) {
  return on ? <Chip className={className} /> : null
}

function Chip({ className }: { className: string }) {
  const { live, hour, sky } = useLiveSky()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  if (!live) return null
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${live.name}, ${live.temp} degrees. Open the weather.`}
        className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-2/80 py-0.5 pl-1 pr-2 text-xs font-semibold text-ink backdrop-blur-md outline-none active:opacity-70 focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${className}`}
      >
        <WeatherIcon condition={sky.condition} className="scale-75" />
        <span aria-hidden="true" className="num">{live.temp}°</span>
      </button>
      <WeatherSheet open={open} onClose={close} sky={sky} live={live} hour={hour} />
    </>
  )
}
