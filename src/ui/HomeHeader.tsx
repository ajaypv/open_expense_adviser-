import { HeaderActions } from './ScreenBar'
import { ProfileButton } from './profile'
import { PlaceChip } from './PlaceChip'
import { useMoneySky } from './skyPref'

let dateFormat: Intl.DateTimeFormat | undefined

interface Props {
  today: Date
}

/** "Good morning" until noon, "Good afternoon" until five, then "Good evening" (and through the small hours). */
export function greetingFor(now: Date): string {
  const h = now.getHours()
  if (h >= 5 && h < 12) return 'Good morning'
  if (h >= 12 && h < 17) return 'Good afternoon'
  return 'Good evening'
}

/**
 * The top of Home: the round profile button on the left (Settings is inside the profile) and the Money / Health switch on the right, then the
 * greeting and today's date under them, with the page's whole width. The month switcher sits below, since it changes what the page shows
 * rather than being part of the title.
 */
export function HomeHeader({ today }: Props) {
  const moneySky = useMoneySky()
  const date = (dateFormat ??= new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' })).format(today)
  return (
    <header className="pt-3">
      {/* The top row is the round profile button (Settings is inside it) and the Money / Health switch; the greeting has the width of the page below. */}
      <div className="flex items-center justify-between gap-3">
        <ProfileButton />
        <HeaderActions />
      </div>
      <div className="mt-3 min-w-0">
        <h1 className="type-greeting truncate">
          <span className="sr-only">Home. </span>
          {greetingFor(today)}
        </h1>
        <div className="mt-0.5 flex min-w-0 items-center gap-2">
          <p className="truncate text-sm text-ink-2">{date}</p>
          <PlaceChip on={moneySky} />
        </div>
      </div>
    </header>
  )
}
