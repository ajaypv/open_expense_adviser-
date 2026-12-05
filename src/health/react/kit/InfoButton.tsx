import { haptics } from '../../core/haptics'
import { INFO, type InfoKey } from '../../data/info'
import { HealthIcon } from '../../ui/HealthIcon'
import { useHealthUi } from '../HealthUi'

/**
 * What `openSheet('info', props)` is given. The usual way is `{ info: 'sleepScore' }`, one of the keys of `data/info.ts`, which has the
 * words written by hand. A screen can also pass its own words: `{ title, what, usual?, moves? }`.
 */
export type InfoSheetProps = { info: InfoKey } | { title: string; what: string; usual?: string; moves?: string[] } | { title: string; parts: { title: string; text: string }[] }

/**
 * The small "i" next to a number; it opens the sheet that says what the number is, what is usual and what moves it. Put it in the head of a
 * card (`CardHead` has an `info` prop that does this). Inside a card that is a shortcut it still works: it stops the card's own tap.
 */
export function InfoButton({ info }: { info: InfoKey }) {
  const { openSheet } = useHealthUi()
  return (
    <button
      type="button"
      aria-label={`About ${INFO[info].title}`}
      onClick={(e) => {
        e.stopPropagation()
        haptics.tap()
        openSheet('info', { info } satisfies InfoSheetProps)
      }}
      className="relative z-10 -my-2.5 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 active:bg-surface-2 [@media(hover:hover)]:hover:bg-surface-2"
    >
      <HealthIcon name="info" size={18} />
    </button>
  )
}
