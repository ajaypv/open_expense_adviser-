import { createContext, useContext } from 'react'
import { ChevronLeft, UserRound } from 'lucide-react'

interface ProfileLinks {
  /** Opens the Profile screen (which holds Settings). */
  open: () => void
  /** Leaves it for Home. */
  close: () => void
}

/** What the profile buttons do: the app gives this. Without it (a screen drawn on its own) there are no such buttons. */
const Links = createContext<ProfileLinks | null>(null)
export const ProfileProvider = Links.Provider
export function useProfile() {
  return useContext(Links)
}

/** The same pill as the Money / Health / Connect switch across from it (its colour, ring and height), so the two ends of the top row read as a pair on the sky. */
const round =
  'flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink shadow-[inset_0_0_0_1px_var(--ring)] transition-transform active:scale-95 [@media(hover:hover)]:hover:bg-surface-2/80'

/** The round button at the top left of a screen: your profile, and Settings inside it. */
export function ProfileButton() {
  const links = useContext(Links)
  if (!links) return null
  return (
    <button type="button" onClick={links.open} aria-label="Profile and settings" className={round}>
      <UserRound size={19} strokeWidth={1.9} aria-hidden="true" />
    </button>
  )
}

/** On the Profile screen itself, the same place has the way back to Home. */
export function ProfileBack() {
  const links = useContext(Links)
  if (!links) return null
  return (
    <button type="button" onClick={links.close} aria-label="Back to Home" className={round}>
      <ChevronLeft size={20} strokeWidth={1.9} aria-hidden="true" />
    </button>
  )
}
