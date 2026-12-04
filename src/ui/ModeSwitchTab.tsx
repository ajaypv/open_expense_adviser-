import { useAppMode } from './appMode'
import { Icon } from './Icon'

/**
 * The last tab on both bottom bars, drawn exactly as the others are: an icon over its name, muted, in the same size. It names where it goes
 * (a heart and "Health" while in Money, a card and "Money" while in Health) and is never marked as the current place, since pressing it
 * leaves for the other half of the app.
 */
export function ModeSwitchTab() {
  const { mode, toggle } = useAppMode()
  const toHealth = mode === 'money'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={toHealth ? 'Switch to Health' : 'Switch to Money'}
      className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-full text-xs font-medium text-muted active:opacity-70 short:min-h-11"
    >
      <span aria-hidden="true" className="flex h-7 w-10 items-center justify-center rounded-full">
        <Icon name={toHealth ? 'heart' : 'card'} size={21} />
      </span>
      <span aria-hidden="true" className="short:sr-only">
        {toHealth ? 'Health' : 'Money'}
      </span>
    </button>
  )
}
