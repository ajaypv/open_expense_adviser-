import { HeaderActions } from './ScreenBar'
import { ReviewButton } from '../autolog/ReviewList'
import { ProfileButton } from './profile'
// import { TodayButton } from './TodaySheet' // switched off for now
import { PlaceChip } from './PlaceChip'
import { useMoneySky } from './skyPref'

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
export function HomeHeader(_props: Props) {
  const moneySky = useMoneySky()
  return (
    <header className="pt-3">
      {/* The top row is the round profile button (Settings is inside it) and the Money / Health switch; the greeting has the width of the page below. */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ProfileButton />
          <ReviewButton />
        </div>
        <HeaderActions />
      </div>
      <h1 className="sr-only">Home</h1>
      <div className="mt-2 flex min-w-0 items-center">
        <PlaceChip on={moneySky} />
      </div>
    </header>
  )
}
