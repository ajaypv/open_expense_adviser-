import { Footprints, HeartPulse, Shirt, Users, Wallet } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger } from '../components/motion/tabs'
import { haptics } from '../health/core/haptics'
import { sounds } from '../health/core/sounds'
import { useAppMode, useEnabledModes, type AppMode } from './appMode'

/**
 * Money, Health or Connect: a small switch for the top right corner of every screen, in both halves of the app. It is beUI's Tabs as a segment with
 * an icon for each half (a wallet, a heart, two people), so it takes no more room than a round button: the marker springs across, in the app's own colours,
 * and ticks when Sounds is on. `ai-scope` gives the beUI parts the app's colours.
 */
export function ModeSwitch() {
  const { mode, setMode } = useAppMode()
  const on = useEnabledModes()
  // Only Money is on: there is nothing to switch to.
  if (on.length < 2) return null
  return (
    <Tabs<AppMode>
      className="ai-scope shrink-0"
      variant="segment"
      sound={sounds.enabled()}
      value={mode}
      onValueChange={(next) => {
        haptics.select()
        setMode(next)
      }}
    >
      <TabsList aria-label="Money, Health, Connect, Walk or Style" className="bg-surface-2 shadow-[inset_0_0_0_1px_var(--ring)]">
        {on.includes('money') && <TabsTrigger value="money" aria-label="Money" title="Money" className="min-h-10 px-2.5">
          <Wallet size={16} aria-hidden="true" />
        </TabsTrigger>}
        {on.includes('health') && <TabsTrigger value="health" aria-label="Health" title="Health" className="min-h-10 px-2.5">
          <HeartPulse size={16} aria-hidden="true" />
        </TabsTrigger>}
        {on.includes('connect') && <TabsTrigger value="connect" aria-label="Connect" title="Connect" className="min-h-10 px-2.5">
          <Users size={16} aria-hidden="true" />
        </TabsTrigger>}
        {on.includes('walk') && <TabsTrigger value="walk" aria-label="Walk" title="Walk" className="min-h-10 px-2.5">
          <Footprints size={16} aria-hidden="true" />
        </TabsTrigger>}
        {on.includes('dress') && <TabsTrigger value="dress" aria-label="Style" title="Style" className="min-h-10 px-2.5">
          <Shirt size={16} aria-hidden="true" />
        </TabsTrigger>}
      </TabsList>
    </Tabs>
  )
}
