import { HealthIcon } from '../../../ui/HealthIcon'
import { useVersion } from '../../kit/useVersion'
import { streak } from './homeData'

/** A flame and the number of days in a row with a meal logged. */
export function StreakChip() {
  useVersion() // a meal was logged (or removed) elsewhere: count again
  const n = streak()
  return (
    <div
      role="img"
      aria-label={n === 1 ? '1 day of meals logged in a row' : `${n} days of meals logged in a row`}
      className="flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 shadow-[0_0_0_1px_var(--ring)]"
    >
      <HealthIcon name="flame" size={18} className="fill-[#fbbf24] stroke-[#d97706]" />
      <b className="num text-base text-ink">{n}</b>
    </div>
  )
}
