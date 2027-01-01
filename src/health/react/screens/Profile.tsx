import { useEffect, useState } from 'react'
import { AreaCards } from '../../../ui/AreaCards'
import { Icon } from '../../../ui/Icon'
import { ProfileHero } from '../../../ui/ProfileHero'
import { clearStartPart, startsOnPart } from '../../../ui/profileLink'
import { useBackClose } from '../../../ui/backStack'
import { setClockFormat, useClockFormat } from '../../core/clockFormat'
import { haptics } from '../../core/haptics'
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
  const clockFmt = useClockFormat()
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
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5">
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold text-ink">Time format</span>
          <span className="mt-0.5 text-xs text-ink-2">
            {clockFmt === '12h' ? '12-hour (e.g. 9:30 PM)' : '24-hour (e.g. 21:30)'}
          </span>
        </div>
        <div role="tablist" aria-label="Time format" className="inline-flex rounded-full border border-line/70 bg-bg p-0.5">
          {(['12h', '24h'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              role="tab"
              aria-selected={clockFmt === fmt}
              onClick={() => {
                haptics.select()
                setClockFormat(fmt)
              }}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                clockFmt === fmt ? 'bg-ink/15 text-ink shadow-sm' : 'text-ink-2'
              }`}
            >
              {fmt === '12h' ? '12h' : '24h'}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
