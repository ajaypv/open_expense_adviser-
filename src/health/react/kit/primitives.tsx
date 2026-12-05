/**
 * The small parts every kit card is made of, so the cards look alike: a card that can be a shortcut to another screen, a titled section,
 * the head line, the big figure, the quiet lines under it, and a thin progress bar.
 */
import type { CSSProperties, ReactNode } from 'react'
import { haptics } from '../../core/haptics'
import type { TabId } from '../../core/store'
import type { InfoKey } from '../../data/info'
import type { IconName } from '../../ui/icons'
import { useHealthUi } from '../HealthUi'
import { HCard, HCardHead, HMeter } from '../ui'
import { InfoButton } from './InfoButton'
import { splitUnit } from './format'
import { TONE, toneOf, type Slug } from './tones'

/**
 * A "stretched" link: a button that covers the whole card it is put in (the card must be `relative`) and opens another screen. Anything
 * interactive inside the card has to sit above it (`relative z-10`), as `InfoButton` does. The old app made a card a link by tagging it;
 * a real button reads better to a screen reader.
 */
export function GoLink({ to, label }: { to: TabId; label: string }) {
  const { setTab } = useHealthUi()
  return <OverlayButton label={label} onClick={() => setTab(to)} />
}

/** The same stretched button for a card that does something other than change screen (open a sheet, say). */
export function OverlayButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="absolute inset-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:bg-ink/5"
    />
  )
}

export interface KitCardProps {
  /** The part of the body the card is about; sets the colour of its icon and bars. */
  slug?: Slug
  /** Spans both columns of a `CardGrid` (the default for everything but a one-reading tile). */
  wide?: boolean
  /** Makes the whole card a shortcut to this screen (tab), named by `goLabel` (for example "Sleep details"). */
  go?: TabId
  goLabel?: string
  /** Makes the whole card a button that does this instead (such as opening a sheet), named by `openLabel`. */
  onOpen?: () => void
  openLabel?: string
  className?: string
  children: ReactNode
}

/** A card: white with the thin ring, the colour of its part of the body in `--c`, and optionally a shortcut to another screen. */
export function KitCard({ slug, wide = true, go, goLabel, onOpen, openLabel, className = '', children }: KitCardProps) {
  const style = { '--c': toneOf(slug) } as CSSProperties
  return (
    <HCard className={`relative min-w-0 ${wide ? 'col-span-2' : ''} ${className}`}>
      <div style={style} data-g={slug}>
        {children}
      </div>
      {go && <GoLink to={go} label={goLabel ?? `Open ${go}`} />}
      {!go && onOpen && <OverlayButton
          label={openLabel ?? 'Open'}
          onClick={() => {
            haptics.select()
            onOpen()
          }}
        />}
    </HCard>
  )
}

/** The cards of a section: two tiles to a row; a `wide` card takes the whole row. */
export function CardGrid({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-2 gap-3 ${className}`}>{children}</div>
}

/** A titled block with a dot in its colour, as the old app's groups. */
export function Section({ slug, title, children, grid = true }: { slug?: Slug; title: string; children: ReactNode; grid?: boolean }) {
  return (
    <section aria-label={title} className="mt-9 first:mt-4">
      <h3 className="mb-3 flex items-center gap-2 text-[1.375rem] font-medium leading-tight text-ink">
        {slug && <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: toneOf(slug) }} />}
        {title}
      </h3>
      {grid ? <CardGrid>{children}</CardGrid> : <div className="flex flex-col gap-3">{children}</div>}
    </section>
  )
}

/** The icon and name of a card, with the "i" for the note behind its number when `info` is given. */
export function CardHead({ icon, label, slug, info, aside }: { icon: IconName; label: string; slug?: Slug; info?: InfoKey; aside?: ReactNode }) {
  return (
    <HCardHead
      icon={icon}
      label={label}
      tone={slug ? TONE[slug] : undefined}
      aside={info || aside ? <span className="flex items-center gap-1">{aside}{info && <InfoButton info={info} />}</span> : undefined}
    />
  )
}

/**
 * The big figure of a card. "42.9 ml/kg/min" is split so the unit is small; text like "6h 44m" is kept whole. `tone` puts a dot of that
 * colour before it (the word or number stays the thing that says the level). Children go after the figure.
 */
export function Value({ text, unit, tone, children, className = '' }: { text: string; unit?: string; tone?: string; children?: ReactNode; className?: string }) {
  const [n, u] = unit === undefined ? splitUnit(text) : [text, unit]
  return (
    <p className={`mt-2 flex flex-wrap items-baseline gap-x-1.5 ${className}`}>
      {tone && <Bullet tone={tone} />}
      <span className="type-greeting tabular-nums text-ink">{n}</span>
      {u && <small className="text-base text-ink-2">{u}</small>}
      {children}
    </p>
  )
}

/** A quiet line under a figure. */
export function Sub({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`mt-1 text-[0.9375rem] leading-snug text-ink-2 ${className}`}>{children}</p>
}

/** The smallest print: where a number comes from and what it is not. */
export function Source({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-sm leading-snug text-muted">{children}</p>
}

/** A short note on its own, in a grey box. */
export function Note({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`rounded-2xl bg-surface-2 p-3 text-[0.9375rem] leading-snug text-ink-2 ${className}`}>{children}</p>
}

/** A coloured dot that goes with a word (the level, the stage, the zone). */
export function Bullet({ tone }: { tone: string }) {
  return <span aria-hidden="true" className="mr-1.5 inline-block size-2 self-center rounded-full align-baseline" style={{ background: tone }} />
}

/** A thin bar for how far along something is, 0 to 100, never thinner than a sliver. The words beside it say the same. */
export function PBar({ pct, label, tone = 'var(--c)' }: { pct: number; label: string; tone?: string }) {
  return (
    <div className="mt-1.5">
      <HMeter label={label} fraction={Math.max(0.03, Math.min(1, pct / 100))} tone={tone} />
    </div>
  )
}

/** What each colour of a chart means, written out with its dot. */
export function Legend({ items }: { items: { label: string; tone: string }[] }) {
  return (
    <ul className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-sm text-ink-2">
      {items.map((i) => (
        <li key={i.label}>
          <Bullet tone={i.tone} />
          {i.label}
        </li>
      ))}
    </ul>
  )
}
