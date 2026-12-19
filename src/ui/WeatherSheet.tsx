import { useEffect, useId, type RefObject } from 'react'
import { WeatherSky } from '../components/weather/WeatherSky'
import { describeCode, MOCK_PLACE, type SkyOfDay } from '../connect/skyOfDay'
import type { LivePlace } from '../connect/livePlace'
import { Dialog } from './Dialog'
import { WEATHER_QUALITY, useWeatherQuality } from './weatherQuality'

const clock = (h: number) => {
  const m = Math.round(h * 60)
  return new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}
const span = (a: number, b: number) => {
  const m = Math.max(0, Math.round((b - a) * 60))
  return `${Math.floor(m / 60)} h ${m % 60} min`
}

/**
 * Opens the weather sky on its own, full screen, with the details behind it: where, what it is like now (and feels like), the day's high and
 * low, humidity, wind, cloud, rain, and the sun's day. The sky is drawn at full quality only while this is open.
 */
export function WeatherSheet({ open, onClose, sky, live, hour }: { open: boolean; onClose: () => void; sky: SkyOfDay; live: LivePlace | null; hour: number }) {
  const title = useId()
  const q = WEATHER_QUALITY[useWeatherQuality()]
  const sunrise = live?.sunrise ?? MOCK_PLACE.sunrise
  const sunset = live?.sunset ?? MOCK_PLACE.sunset
  const facts: { label: string; value: string }[] = live
    ? [
        ...(live.feels !== undefined ? [{ label: 'Feels like', value: `${live.feels}°` }] : []),
        ...(live.humidity !== undefined ? [{ label: 'Humidity', value: `${Math.round(live.humidity)}%` }] : []),
        ...(live.wind !== undefined ? [{ label: 'Wind', value: `${live.wind} km/h` }] : []),
        ...(live.cloud !== undefined ? [{ label: 'Cloud cover', value: `${Math.round(live.cloud)}%` }] : []),
        ...(live.rain !== undefined ? [{ label: 'Rain now', value: live.rain > 0 ? `${live.rain} mm` : 'None' }] : []),
      ]
    : []
  const updated = live ? new Date(live.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null
  return (
    <Dialog open={open} onClose={onClose} labelledBy={title} variant="page">
      {open && (
        <div className="relative min-h-dvh overflow-hidden text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.35)]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#2b6fb8]">
            <WeatherSky condition={sky.condition} sun={sky.sun} grade={sky.grade} quality={q.sheetQuality} fps={q.sheetFps} />
          </div>
          <div className="relative mx-auto flex min-h-dvh max-w-xl flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
            <div className="flex justify-end">
              <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-full bg-black/25 text-xl backdrop-blur-md active:opacity-70">
                ×
              </button>
            </div>
            <div className="mt-6">
              <h2 id={title} className="text-[1.75rem] font-bold leading-tight">{live?.name ?? MOCK_PLACE.name}</h2>
              <p className="mt-1 text-[1.0625rem] text-white/90">{sky.label}{updated ? ` · updated ${updated}` : ''}</p>
              {live && <p className="num mt-6 text-[6rem] font-light leading-none tracking-tight">{`${live.temp}°`}</p>}
              <p className={`${live ? 'mt-2' : 'mt-6'} text-[1.375rem] font-medium`}>{live ? describeCode(live.code) : 'A sample day'}</p>
              {live && <p className="mt-1 text-[1.0625rem] text-white/90">{`High ${live.high}°, low ${live.low}°`}</p>}
            </div>

            {facts.length > 0 && (
              <dl className="mt-8 grid grid-cols-2 gap-3">
                {facts.map((f) => (
                  <div key={f.label} className="rounded-3xl bg-black/25 p-4 backdrop-blur-md">
                    <dt className="text-[0.875rem] text-white/80">{f.label}</dt>
                    <dd className="num mt-1 text-[1.5rem] font-medium">{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="mt-3 rounded-3xl bg-black/25 p-4 backdrop-blur-md">
              <p className="text-[0.875rem] text-white/80">The sun today</p>
              <div className="mt-2 flex justify-between gap-3 text-[1.125rem]">
                <span>Sunrise <b className="num ml-1 font-semibold">{clock(sunrise)}</b></span>
                <span>Sunset <b className="num ml-1 font-semibold">{clock(sunset)}</b></span>
              </div>
              <p className="mt-2 text-[0.9375rem] text-white/85">{`Daylight for ${span(sunrise, sunset)}. It is ${clock(hour)} there now.`}</p>
            </div>

            <p className="mt-auto pt-6 text-[0.8125rem] leading-snug text-white/80">
              {live
                ? 'Weather from Open-Meteo and the area name from BigDataCloud, for your position rounded to about 1 km.'
                : 'This is a sample day. Turn on real location and weather in Connect, under You, to see yours.'}
            </p>
          </div>
        </div>
      )}
    </Dialog>
  )
}

/**
 * A tap on the sky itself: a tap in the band the sky fills that lands on nothing that does something (not a button, link, tab or field) calls
 * `onOpen`. `sky` is the sky's own box, and the listener sits on the page it is drawn in.
 */
export function useSkyTap(sky: RefObject<HTMLElement | null>, onOpen: () => void, on = true) {
  useEffect(() => {
    const box = sky.current
    const page = box?.parentElement
    if (!on || !box || !page) return
    const tap = (e: MouseEvent) => {
      const t = e.target as Element | null
      if (!t || t.closest('dialog,button,a,input,select,textarea,summary,label,[role=tab],[role=button],[role=radio],[role=switch],[role=slider],[data-no-sky]')) return
      const r = box.getBoundingClientRect()
      if (e.clientY < r.top || e.clientY > r.bottom) return
      onOpen()
    }
    page.addEventListener('click', tap)
    return () => page.removeEventListener('click', tap)
  }, [sky, onOpen, on])
}
