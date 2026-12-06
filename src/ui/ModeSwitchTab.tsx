import { useAppMode } from './appMode'
import { Icon } from './Icon'

/**
 * The last tab on both bottom bars, drawn like the others: an icon over its name, in the same size. It names where it goes (a heart and
 * "Health" while in Money, a card and "Money" while in Health) and is never marked as the current place, since pressing it leaves for the
 * other half of the app. Its one difference is colour, so it reads as a switch: green for Health, violet for Money, on a soft tint of the same.
 */
export function ModeSwitchTab() {
  const { mode, toggle } = useAppMode()
  const toHealth = mode === 'money'
  // The colour is mixed with the page's ink, so it is darker on a light page and lighter on a dark one (the app's theme, not the phone's).
  const tone = toHealth ? 'text-[color-mix(in_oklab,#10b981_60%,var(--ink))]' : 'text-[color-mix(in_oklab,#8b5cf6_60%,var(--ink))]'
  const tint = toHealth ? 'bg-emerald-500/15' : 'bg-violet-500/15'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={toHealth ? 'Switch to Health' : 'Switch to Money'}
      className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-full text-xs font-medium active:opacity-70 short:min-h-11 ${tone}`}
    >
      <span aria-hidden="true" className={`flex h-7 w-10 items-center justify-center rounded-full ${tint}`}>
        <Icon name={toHealth ? 'heart' : 'card'} size={21} />
      </span>
      <span aria-hidden="true" className="short:sr-only">
        {toHealth ? 'Health' : 'Money'}
      </span>
    </button>
  )
}
