import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import Carousel from '@/components/Carousel'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'

/** One card of the row at the top of Next: what it is, in its own colour, and what can be done about it. */
export interface DeckCard {
  key: string
  label: string
  icon: IconName
  /** The colour of the thing, as it is on the line below. */
  hue: string
  /** A short line under the name: when it is, or that it is due now. */
  meta?: string
  /** A "+" at the card's corner, for adding another of its kind. */
  plus?: { label: string; onClick: () => void }
  children: ReactNode
}

/** How tall the cards are. The tallest of them (the water bottle, a meal with its buttons) fits; one with a form scrolls inside itself. */
const CARD_HEIGHT = 372

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The React Bits carousel wears the app's own grey and ink rather than its own dark frame and tiles. */
const LOOK = {
  '--carousel-tile': 'var(--surface-2)',
  '--carousel-tile-edge': 'transparent',
  '--carousel-tile-highlight': 'transparent',
  '--carousel-tile-shadow': 'none',
  '--carousel-ink': 'var(--ink)',
  '--carousel-muted': 'var(--ink-2)',
  '--carousel-hover': 'none',
  '--carousel-press': 'none',
} as CSSProperties

/** What is on one card: its colour and name at the top, the "+" if it has one, then what goes with it. */
function Slide({ card: c }: { card: DeckCard }) {
  return (
    <div className="h-full overflow-y-auto overscroll-contain p-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full text-white" style={{ background: c.hue }}>
          <HealthIcon name={c.icon} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[1.0625rem] font-semibold leading-tight text-ink">{c.label}</h3>
          {c.meta && <p className="text-[0.8125rem] text-ink-2">{c.meta}</p>}
        </div>
        {c.plus && (
          <button
            type="button"
            aria-label={c.plus.label}
            onClick={c.plus.onClick}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] outline-none transition-transform duration-150 active:scale-90"
          >
            <HealthIcon name="plus" size={18} />
          </button>
        )}
      </div>
      <div className="mt-3">{c.children}</div>
    </div>
  )
}

/**
 * Every card of the day in one row at the top, in the React Bits carousel: drag them sideways and they glide into place with a slice of the
 * neighbours showing at the edges. Under the row is a strip with one small icon for each card; the icon of the card in view is filled in its
 * colour and the others are grey, and tapping one brings that card in. Which card is in view is told to the page (`onIndex`), which lights the
 * same thing on the line of the day below. The pager that holds Home leaves a sideways drag on the row alone.
 */
export function Deck({ cards, index, onIndex }: { cards: DeckCard[]; index: number; onIndex: (i: number) => void }) {
  const strip = useRef<HTMLDivElement>(null)
  const at = Math.max(0, Math.min(index, cards.length - 1))

  // A card comes or goes (something was added, or done): the one in view stays in view, wherever it has moved to.
  const sig = cards.map((c) => c.key).join('|')
  const shown = useRef({ sig, key: cards[at]?.key })
  useLayoutEffect(() => {
    const was = shown.current
    if (was.sig !== sig) {
      const now = cards.findIndex((c) => c.key === was.key)
      shown.current = { sig, key: was.key }
      if (now >= 0 && now !== at) {
        onIndex(now)
        return
      }
    }
    shown.current = { sig, key: cards[at]?.key }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, at])

  // The icon of the card in view stays in view on the strip.
  useEffect(() => {
    const el = strip.current
    const kid = el?.children[at] as HTMLElement | undefined
    if (el && kid) el.scrollTo({ left: kid.offsetLeft - (el.clientWidth - kid.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' })
  }, [at])

  return (
    <div>
      <div data-no-pager className="-mx-5">
        <Carousel
          label="Cards for today"
          items={cards.map((c) => (
            <Slide key={c.key} card={c} />
          ))}
          baseWidth="100%"
          height={CARD_HEIGHT}
          peek={26}
          gap={10}
          radius={24}
          frame={false}
          effect="scale"
          indicator="none"
          index={at}
          onChange={onIndex}
          style={LOOK}
        />
      </div>

      <div
        ref={strip}
        data-no-pager
        role="group"
        aria-label="Pick a card"
        className="relative mt-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>:first-child]:ml-auto [&>:last-child]:mr-auto"
      >
        {cards.map((c, i) => {
          const on = i === at
          return (
            <button
              key={c.key}
              type="button"
              aria-label={`Show ${c.label}`}
              aria-current={on ? 'true' : undefined}
              onClick={() => onIndex(i)}
              className={`grid size-9 shrink-0 place-items-center rounded-full outline-none transition-[background-color,color,transform] duration-200 active:scale-90 motion-reduce:transition-none ${on ? 'scale-110 text-white' : 'bg-surface-2 text-ink-2'}`}
              style={on ? { background: c.hue } : undefined}
            >
              <HealthIcon name={c.icon} size={16} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
