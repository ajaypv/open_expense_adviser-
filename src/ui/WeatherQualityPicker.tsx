import { WEATHER_QUALITY, setWeatherQuality, useWeatherQuality, type WeatherQuality } from './weatherQuality'

/** Low, Medium or High for the moving weather sky, with what the chosen one means under it. Sits under the "Weather sky" switch. */
export function WeatherQualityPicker({ className = '' }: { className?: string }) {
  const value = useWeatherQuality()
  return (
    <div className={className}>
      <p className="text-sm font-medium text-ink">Sky quality</p>
      <div role="radiogroup" aria-label="Sky quality" className="mt-1.5 grid grid-cols-3 gap-1 rounded-full bg-surface-2 p-1 shadow-[inset_0_0_0_1px_var(--ring)]">
        {(Object.keys(WEATHER_QUALITY) as WeatherQuality[]).map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => setWeatherQuality(id)}
            className={`min-h-10 rounded-full text-sm font-semibold transition-colors motion-reduce:transition-none ${value === id ? 'bg-btn text-btn-ink' : 'text-ink-2 active:bg-surface'}`}
          >
            {WEATHER_QUALITY[id].label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-sm text-ink-2">{WEATHER_QUALITY[value].detail}</p>
    </div>
  )
}
