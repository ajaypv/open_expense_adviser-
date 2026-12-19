import { Check } from 'lucide-react'
import { useMemo } from 'react'
import { BouncyAccordion } from '../../components/motion/bouncy-accordion'
import { NumberTicker } from '../../components/motion/number-ticker'
import { Switch } from '../../components/motion/switch'
import { Tabs, TabsList, TabsTrigger } from '../../components/motion/tabs'
import { Input } from '../../components/ui/input'
import { haptics } from '../../health/core/haptics'
import { sounds } from '../../health/core/sounds'
import { WeatherIcon } from '../../components/weather/WeatherIcon'
import { describeCode, PREVIEW_HOURS, PREVIEW_WEATHER, type Weather } from '../skyOfDay'
import { setLiveEnabled, useLiveState } from '../livePlace'
import { WeatherQualityPicker } from '../../ui/WeatherQualityPicker'
import { INTERESTS, ME, type InterestId, type Person } from '../data'
import { KIND_ICON } from '../activityIcons'
import { ProfileTabs } from '../ProfileView'
import { useConnect } from '../store'
import { Block, PersonAvatar } from '../ui'

const KIND_HINT: Record<InterestId, string> = { running: 'Runs and jogs', walking: 'Walks and hikes', yoga: 'Yoga and stretching', gym: 'Strength and training', other: 'Anything else' }
const SKY_ICON: Record<Weather, 'sunny' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog'> = { clear: 'sunny', cloudy: 'cloudy', drizzle: 'rain', rain: 'storm', snow: 'snow', fog: 'fog' }
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const SLOTS = { early: { label: 'Early', at: '6:30 am' }, midday: { label: 'Midday', at: '12:30 pm' }, evening: { label: 'Evening', at: '6:30 pm' } } as const

/**
 * You: your own profile, drawn exactly as other people see it (the same photo, figures, week, activity and badges as theirs, so what you
 * choose here is what they will find), and under it the choices that make it: your name, what you do, when you are free, and who can find you.
 */
export default function You() {
  const liveS = useLiveState()
  const { name, setName, interests, toggleInterest, freeDays, toggleDay, slot, setSlot, visible, setVisible, waved, joined, skyHour, setSkyHour, skyWeather, setSkyWeather } = useConnect()

  // You, as a person like the others, so the same profile parts can draw you.
  const me = useMemo<Person>(() => {
    const days = freeDays.map((d) => DAYS[d]).join(', ')
    return {
      id: 'me',
      name: name.trim() || 'You',
      area: ME.area,
      km: 0,
      bearing: 0,
      interests: interests.length ? interests : ['walking'],
      about: interests.length ? 'This is how you look to people nearby.' : 'Pick what you do below, so people who do the same can find you.',
      match: '',
      status: visible ? 'Shown to people near you' : 'Hidden from the map',
      out: visible,
      usual: days ? [`${days} ${SLOTS[slot].at} · Near you`] : [],
      fit: 100,
      mutual: 0,
    }
  }, [name, interests, freeDays, slot, visible])

  return (
    <div className="space-y-8">
      <section className="flex items-center gap-4">
        <div className="size-[88px] shrink-0">
          <PersonAvatar person={me} size="fill" />
        </div>
        <div className="min-w-0 flex-1">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 28))}
            aria-label="Your name"
            placeholder="Your name"
            className="h-auto rounded-none border-0 border-b border-transparent bg-transparent px-0 py-0.5 text-[1.375rem] font-bold leading-tight tracking-tight shadow-none transition-colors focus-visible:border-[var(--c-accent)] focus-visible:ring-0 dark:bg-transparent"
          />
          <p className="mt-0.5 truncate text-sm text-ink-2">{ME.area}</p>
          <p className="mt-1 flex items-center gap-2 text-sm font-medium" style={{ color: visible ? 'var(--c-live)' : 'var(--ink-2)' }}>
            <span className="size-2 rounded-full" style={{ background: visible ? 'var(--c-live)' : 'var(--ink-2)' }} aria-hidden="true" />
            {visible ? 'Showing on the map' : 'Hidden from the map'}
          </p>
        </div>
      </section>

      <section className="flex gap-8" aria-label="Your numbers">
        <Figure value={waved.size} label="waved" />
        <Figure value={joined.size} label={joined.size === 1 ? 'plan going' : 'plans going'} />
        <Figure value={interests.length} label={interests.length === 1 ? 'activity' : 'activities'} />
      </section>

      <section aria-label="How others see you">
        <h2 className="type-title mb-1 text-[1.25rem]">How others see you</h2>
        <p className="mb-4 text-sm text-ink-2">The same page they open when they pick you. It changes as you change the choices below.</p>
        <ProfileTabs person={me} />
      </section>

      <Block title="What you do" hint="This is how you are matched with people and plans.">
        <ul className="grid grid-cols-2 gap-3" aria-label="What you do">
          {INTERESTS.map((i, n) => {
            const on = interests.includes(i.id)
            const Icon = KIND_ICON[i.id]
            return (
              <li key={i.id} className={n === INTERESTS.length - 1 && INTERESTS.length % 2 === 1 ? 'col-span-2' : ''}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    haptics.select()
                    toggleInterest(i.id)
                  }}
                  className="glass-card relative flex w-full flex-col items-stretch gap-3 rounded-3xl p-3.5 text-start outline-none transition-[box-shadow,background-color,transform] duration-200 focus-visible:ring-2 active:scale-[0.97] motion-reduce:transition-none"
                  style={on ? { background: `color-mix(in oklab, ${i.color} 14%, var(--glass-strong-bg))`, boxShadow: `inset 0 0 0 1.5px ${i.color}, 0 6px 18px color-mix(in oklab, ${i.color} 22%, transparent)` } : undefined}
                >
                  <span className="flex items-start justify-between">
                    <span
                      className="flex size-12 shrink-0 items-center justify-center rounded-2xl transition-[background,color,box-shadow] duration-200"
                      style={
                        on
                          ? { background: `linear-gradient(145deg, color-mix(in oklab, ${i.color} 70%, white), ${i.color})`, color: '#fff', boxShadow: `0 6px 14px color-mix(in oklab, ${i.color} 45%, transparent), inset 0 1px 0 rgb(255 255 255 / 0.4)` }
                          : { background: `color-mix(in oklab, ${i.color} 16%, transparent)`, color: `color-mix(in oklab, ${i.color} 80%, var(--ink))` }
                      }
                      aria-hidden="true"
                    >
                      <Icon size={24} strokeWidth={2} />
                    </span>
                    <span
                      className="flex size-6 shrink-0 items-center justify-center rounded-full transition-[background,box-shadow] duration-200"
                      style={on ? { background: i.color, color: '#fff' } : { boxShadow: 'inset 0 0 0 1.5px var(--ring)' }}
                      aria-hidden="true"
                    >
                      {on && <Check size={14} strokeWidth={3} />}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[1.0625rem] font-semibold leading-tight">{i.label}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-ink-2">{KIND_HINT[i.id]}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Block>

      <Block title="Sky" hint="What the Near you page looks like behind the header. Auto follows your real time of day and the weather.">
        <div className="glass-card rounded-3xl p-4">
          <div className="mb-4 flex items-center gap-3 border-b border-[var(--glass-border)] pb-4">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Use my real location and weather</span>
              <span className="mt-0.5 block text-sm text-ink-2">
                {!liveS.enabled
                  ? 'Off: the page shows a sample day in Bandra West.'
                  : liveS.status === 'denied'
                    ? 'Location is blocked, so the sample day shows. Allow location for this app to use it.'
                    : liveS.status === 'locating' && !liveS.live
                      ? 'Finding where you are…'
                      : liveS.live
                        ? `${liveS.live.name}: ${describeCode(liveS.live.code)}, ${liveS.live.temp}°${liveS.live.feels !== undefined ? `, feels like ${liveS.live.feels}°` : ""}${liveS.live.humidity !== undefined ? `, humidity ${liveS.live.humidity}%` : ""}${liveS.live.wind !== undefined ? `, wind ${liveS.live.wind} km/h` : ""}. Your rounded position goes to Open-Meteo for the forecast and to BigDataCloud for the area name.`
                        : 'Could not reach the weather service, so the sample day shows.'}
              </span>
            </span>
            <Switch className="ai-scope" sound={sounds.enabled()} checked={liveS.enabled} onCheckedChange={setLiveEnabled} ariaLabel="Use my real location and weather" />
          </div>
          <WeatherQualityPicker className="mb-4 border-b border-[var(--glass-border)] pb-4" />
          <p className="mb-2 text-sm font-semibold text-ink-2">Time of day</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Time of day">
            {[{ label: 'Auto', hour: null as number | null }, ...PREVIEW_HOURS].map((o) => {
              const on = skyHour === o.hour
              return (
                <button
                  key={o.label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    haptics.select()
                    setSkyHour(o.hour)
                  }}
                  className="min-h-10 rounded-full px-4 text-sm font-medium outline-none transition-[background-color,color,box-shadow] duration-200 focus-visible:ring-2 active:scale-95 motion-reduce:transition-none"
                  style={on ? { background: 'var(--c-accent)', color: 'var(--c-accent-ink)' } : { background: 'color-mix(in oklab, var(--ink) 6%, transparent)', color: 'var(--ink)' }}
                >
                  {o.label}
                </button>
              )
            })}
          </div>
          <p className="mb-2 mt-4 text-sm font-semibold text-ink-2">Weather</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Weather">
            {([{ id: 'clear', label: 'Auto' }, ...PREVIEW_WEATHER] as { id: Weather; label: string }[]).map((o) => {
              const on = skyWeather === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    haptics.select()
                    setSkyWeather(o.id)
                  }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full py-1 pe-4 ps-3 text-sm font-medium outline-none transition-[background-color,color,box-shadow] duration-200 focus-visible:ring-2 active:scale-95 motion-reduce:transition-none"
                  style={on ? { background: 'var(--c-accent)', color: 'var(--c-accent-ink)' } : { background: 'color-mix(in oklab, var(--ink) 6%, transparent)', color: 'var(--ink)' }}
                >
                  <WeatherIcon condition={SKY_ICON[o.id]} className="scale-90" />
                  {o.label}
                </button>
              )
            })}
          </div>
        </div>
      </Block>

      <Block title="When you are free" hint="So the people who match you are the ones who can really meet.">
        <div className="flex justify-between gap-1.5" role="group" aria-label="Days you are free">
          {DAYS.map((d, i) => {
            const on = freeDays.includes(i)
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={d}
                onClick={() => {
                  haptics.select()
                  toggleDay(i)
                }}
                className="flex size-11 items-center justify-center rounded-full text-sm font-semibold transition-[background-color,color,transform] duration-200 active:scale-90 motion-reduce:transition-none"
                style={on ? { background: 'var(--c-accent)', color: 'var(--c-accent-ink)' } : { background: 'var(--surface)', color: 'var(--ink-2)', boxShadow: '0 0 0 1px var(--ring)' }}
              >
                {d.slice(0, 1)}
              </button>
            )
          })}
        </div>
        <Tabs<string>
          className="ai-scope mt-4"
          variant="segment"
          sound={sounds.enabled()}
          value={slot}
          onValueChange={(v) => {
            haptics.select()
            setSlot(v as keyof typeof SLOTS)
          }}
        >
          <TabsList aria-label="Time of day" className="w-full bg-surface-2">
            {(Object.keys(SLOTS) as (keyof typeof SLOTS)[]).map((k) => (
              <TabsTrigger key={k} value={k} className="min-h-10 flex-1 text-sm">
                {SLOTS[k].label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </Block>

      <Block title="Who can find you">
        <div className="flex items-center justify-between gap-4">
          <span className="min-w-0">
            <span className="block font-semibold">Show me on the map</span>
            <span className="mt-0.5 block text-sm text-ink-2">{visible ? 'People near you can see you and wave.' : 'You can look, but nobody can see you.'}</span>
          </span>
          <Switch className="ai-scope" sound={sounds.enabled()} checked={visible} onCheckedChange={setVisible} ariaLabel="Show me on the map" />
        </div>
        <div className="ai-scope mt-4">
          <BouncyAccordion
            onValueChange={() => haptics.select()}
            items={[
              {
                id: 'seen',
                title: 'What others see',
                description: (
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
                    <li>Your name, your photo and the activities you picked.</li>
                    <li>A rounded distance, such as “about 1 km”, never your exact spot.</li>
                    <li>The days and time of day you said you are free.</li>
                  </ul>
                ),
              },
              {
                id: 'never',
                title: 'What is never shared',
                description: (
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
                    <li>Anything from Money or Health.</li>
                    <li>Where you are right now, unless you choose to share it for a plan.</li>
                    <li>Messages, until you have waved at each other.</li>
                  </ul>
                ),
              },
            ]}
          />
        </div>
      </Block>

      <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-ink-2">
        This is a preview with sample people. Nothing you do here is sent anywhere or saved, and your location is not read yet.
      </p>
    </div>
  )
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <p className="text-[1.75rem] font-bold leading-none tracking-tight">
        <NumberTicker value={value} />
      </p>
      <p className="mt-1.5 text-sm text-ink-2">{label}</p>
    </div>
  )
}
