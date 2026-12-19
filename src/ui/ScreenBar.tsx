import { Icon } from './Icon'
import { ProfileBack, ProfileButton } from './profile'
import { ModeSwitch } from './ModeSwitch'
import { PlaceChip } from './PlaceChip'
import { useMoneySky } from './skyPref'

/** The round button at the top right of a screen that opens Settings: the one place Settings is reached from. */
export function SettingsButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Settings"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 [@media(hover:hover)]:hover:bg-surface-2"
    >
      <Icon name="sliders" size={20} />
    </button>
  )
}

/** The round button beside Settings that opens your year as reels: a tile with a play mark, the same size and look as Settings. */
export function ReelsButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Your year in reels"
      aria-haspopup="dialog"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 [@media(hover:hover)]:hover:bg-surface-2"
    >
      <Icon name="reels" size={20} />
    </button>
  )
}

interface ActionProps {
  onOpenSettings?: () => void
  onOpenReels?: () => void
}

/** The top right of a screen: the round button for your year as reels (only Insights has one), then the small Money / Health switch, which is always last. Goals are a section of Home, and Settings is a tab in the bottom bar. */
export function HeaderActions({ onOpenReels }: ActionProps) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      {onOpenReels && <ReelsButton onClick={onOpenReels} />}
      <ModeSwitch />
    </div>
  )
}

/**
 * The top of Activity and Insights, laid out like the top of Home: the name of the screen on the left in the title face, the round
 * buttons on the right (reels, then the Money / Health switch), and the round profile button before the title. Without a handler (a screen drawn on its own) there is only the title.
 */
export function ScreenBar({ title, profile = true, ...actions }: { title: string; /** Whether the round profile button shows at the top left (it does not on the Profile screen itself). */ profile?: boolean } & ActionProps) {
  const moneySky = useMoneySky()
  return (
    <header className="flex items-center justify-between gap-3 pt-3">
      <div className="flex min-w-0 items-center gap-3">
        {/* The profile (and Settings in it) is the round button at the top left, and on the Profile screen itself it is the way back. */}
        {profile ? <ProfileButton /> : <ProfileBack />}
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="type-greeting truncate">{title}</h1>
          <PlaceChip on={moneySky} />
        </div>
      </div>
      <HeaderActions {...actions} />
    </header>
  )
}
