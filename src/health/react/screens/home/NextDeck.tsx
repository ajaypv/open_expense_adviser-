import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Carousel from '@/components/Carousel'
import { HealthIcon } from '../../../ui/HealthIcon'
import { LiveContext } from '../../../../ui/liveContext'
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

/** The cards are as tall as the one in view needs, between these (a form taller than the most scrolls inside its card). */
const MIN_HEIGHT = 250
const MAX_HEIGHT = 440
/** What a card has round its content: its padding, top and bottom. */
const PAD = 32

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The React Bits carousel wears the app's own grey and ink rather than its own dark frame and tiles. */
const LOOK = {
  '--carousel-tile': 'transparent',
  '--carousel-tile-edge': 'transparent',
  '--carousel-tile-highlight': 'transparent',
  '--carousel-tile-shadow': 'none',
  '--carousel-ink': 'var(--ink)',
  '--carousel-muted': 'var(--ink-2)',
  '--carousel-hover': 'none',
  '--carousel-press': 'none',
} as CSSProperties

/** What is on one card: its colour and name at the top, the "+" if it has one, then what goes with it. */
function Slide({ card: c, live }: { card: DeckCard; live: boolean }) {
  return (
    <LiveContext.Provider value={live}>
    <div
      className="h-full overflow-y-auto overscroll-contain p-4 shadow-[0_6px_18px_-8px_rgb(0_0_0/0.25)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ background: `linear-gradient(180deg, color-mix(in oklab, ${c.hue} 16%, var(--surface-2)) 0%, var(--surface-2) 46%)` }}
    >
      <div data-deck-body>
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
    </div>
    </LiveContext.Provider>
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
  const stage = useRef<HTMLDivElement>(null)
  const at = Math.max(0, Math.min(index, cards.length - 1))
  // The height of the cards follows the one in view, so a short card has no empty space under it.
  const [height, setHeight] = useState(MAX_HEIGHT)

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

  useEffect(() => {
    const body = stage.current?.querySelectorAll<HTMLElement>('[data-deck-body]')[at]
    if (!body) return
    const fit = () => setHeight(Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.ceil(body.offsetHeight) + PAD)))
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(fit)
    watch.observe(body)
    return () => watch.disconnect()
  }, [at, sig])

  // The icon of the card in view stays in view on the strip.
  useEffect(() => {
    const el = strip.current
    const kid = el?.children[at] as HTMLElement | undefined
    if (el && kid) el.scrollTo({ left: kid.offsetLeft - (el.clientWidth - kid.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' })
  }, [at])

  return (
    <div>
      {/* Straight on the page: the cards run out to the screen's edges, and the neighbours of the one in view show a slice at each side. */}
      <div ref={stage} data-no-pager className="-mx-5">
        <Carousel
          label="Cards for today"
          items={cards.map((c, i) => (
            <Slide key={c.key} card={c} live={i === at} />
          ))}
          baseWidth="100%"
          height={height}
          peek={26}
          gap={10}
          radius={24}
          frame={false}
          effect="scale"
          fade={false}
          indicator="none"
          index={at}
          onChange={onIndex}
          style={LOOK}
        />
      </div>

      {/* The dock under the cards: a rounded bar of small icons, the one in view opened out into a pill with its name, in its own colour. */}
      <div
        ref={strip}
        data-no-pager
        role="group"
        aria-label="Pick a card"
        className="relative mx-auto mt-2.5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-surface-2 p-1 shadow-[0_0_0_1px_var(--ring)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              className={`flex h-9 shrink-0 items-center rounded-full outline-none transition-[background-color,color,padding] duration-300 ease-out active:scale-95 motion-reduce:transition-none ${on ? 'gap-1.5 pl-2.5 pr-3.5 text-white' : 'w-9 justify-center text-ink-2'}`}
              style={on ? { background: c.hue } : undefined}
            >
              <HealthIcon name={c.icon} size={16} />
              {on && <span className="max-w-28 truncate text-[0.8125rem] font-semibold leading-none">{c.label}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
