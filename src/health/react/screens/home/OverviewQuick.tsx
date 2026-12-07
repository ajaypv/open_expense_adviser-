import { ClickBurst } from '@/components/motion/click-burst'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { WATER_STEP, addWater } from '../../../data/water'
import type { IconName } from '../../../ui/icons'
import { HealthIcon } from '../../../ui/HealthIcon'
import { useHealthUi } from '../../HealthUi'
import { OV } from './overviewColors'

/** Plain round buttons with the icon in the text colour, as in the design. */
const ACCENT = 'var(--ink)'

function Round({ label, icon, color, onClick, burst }: { label: string; icon: IconName; color: string; onClick: () => void; burst?: boolean }) {
  const button = (
    <button
      type="button"
      onClick={() => {
        haptics.select()
        onClick()
      }}
      aria-label={label}
      className="grid size-[3.75rem] place-items-center rounded-full outline-none transition-transform focus-visible:ring-2 focus-visible:ring-[var(--ring)] active:scale-95 motion-reduce:transition-none"
      style={{ color, background: 'var(--surface-2)' }}
    >
      <HealthIcon name={icon} size={26} />
    </button>
  )
  return (
    <li className="flex flex-col items-center gap-1.5">
      {burst ? (
        <ClickBurst colors={[OV.teal, OV.amber, OV.pink]} count={10} spread={30}>
          {button}
        </ClickBurst>
      ) : (
        button
      )}
      <span aria-hidden="true" className="text-[0.8125rem] font-medium text-ink-2">
        {label}
      </span>
    </li>
  )
}

/**
 * Four round buttons for the things done most often through the day: go for a walk (opens Activity), add a glass of water, log a meal and
 * wind down (the breathing exercise). Each is in its own colour, as it is elsewhere in the app; the water one throws a small burst.
 */
export function OverviewQuick() {
  const { openSheet, setTab } = useHealthUi()
  return (
    <section aria-label="Quick actions" className="mt-8">
      <ul className="flex justify-between px-2">
        <Round label="Walk" icon="walk" color={ACCENT} onClick={() => setTab('activity')} />
        <Round
          label="Water"
          icon="droplet"
          color={ACCENT}
          burst
          onClick={() => {
            addWater(new Date(), WATER_STEP)
            haptics.success()
            requestRefresh()
          }}
        />
        <Round label="Meal" icon="food" color={ACCENT} onClick={() => openSheet('food', { mode: 'search' })} />
        <Round label="Wind down" icon="moon" color={ACCENT} onClick={() => openSheet('breathing')} />
      </ul>
    </section>
  )
}
