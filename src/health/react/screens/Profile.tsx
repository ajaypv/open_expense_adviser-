import { useEffect, useState } from 'react'
import { AreaCards } from '../../../ui/AreaCards'
import { Icon } from '../../../ui/Icon'
import { ProfileHero } from '../../../ui/ProfileHero'
import { clearStartPart, startsOnPart } from '../../../ui/profileLink'
import { useBackClose } from '../../../ui/backStack'
import MoreScreen from './More'
import { HealthSettings } from './more/HealthSettings'

/**
 * Health's profile: the same first page as Money's (your name and place, and the Money and Health cards). The Health card opens all of Health's
 * settings on one page: what you record and set up (medicines, food, places, goals, reminders, AI keys and Coach tools, activity recording,
 * screen time, meditation) and then the
 * app's own settings (Health Connect, gestures, haptics, sky, sounds). There is no More tab on the bar any more: it is all here.
 */
export default function ProfileScreen() {
  const [part, setPart] = useState(startsOnPart)
  useEffect(clearStartPart, [])
  useBackClose(part, () => setPart(false))
  if (part) {
    return (
      <div className="pb-24">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setPart(false)} aria-label="Back to Profile" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 shadow-[inset_0_0_0_1px_var(--ring)] active:opacity-70">
            <Icon name="chevLeft" size={22} weight={1.5} />
          </button>
          <h2 className="type-greeting">Health settings</h2>
        </div>
        <MoreScreen embedded />
        <HealthSettings />
      </div>
    )
  }
  return (
    <div className="pb-24">
      <ProfileHero />
      <AreaCards current="health" onOpen={() => setPart(true)} />
    </div>
  )
}
