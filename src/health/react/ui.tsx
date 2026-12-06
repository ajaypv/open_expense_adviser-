/**
 * The small parts every Health screen is built from, so they all look like the rest of the app: HeroUI's Card and Meter, the app's
 * own sheet (`Dialog`), and round, ringed controls. Screens import from here instead of styling their own cards.
 */
import { Card } from '@heroui/react/card'
import { Meter } from '@heroui/react/meter'
import type { CSSProperties, ReactNode } from 'react'
import { Dialog } from '../../ui/Dialog'
import { haptics } from '../core/haptics'
import { HealthIcon } from '../ui/HealthIcon'
import type { IconName } from '../ui/icons'

/** A card, as on the Money side: white on the page with the thin ring. With `onClick` the whole card is a button. */
export function HCard({ children, className = '', onClick, label }: { children: ReactNode; className?: string; onClick?: () => void; label?: string }) {
  if (onClick) {
    return (
      <Card className={`${className} p-0`}>
        <button
          type="button"
          onClick={() => {
            haptics.select()
            onClick()
          }}
          aria-label={label}
          className="block w-full rounded-[inherit] p-4 text-left active:bg-surface-2 [@media(hover:hover)]:hover:bg-surface-2"
        >
          {children}
        </button>
      </Card>
    )
  }
  return (
    <Card className={className}>
      <Card.Content className="p-4">{children}</Card.Content>
    </Card>
  )
}

/** A titled group of cards. */
export function HSection({ title, intro, action, children }: { title: string; intro?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-6 first:mt-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {action}
      </div>
      {intro && <p className="mb-2 text-sm text-ink-2">{intro}</p>}
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  )
}

/** The icon and the name of what a card is about, small and quiet, with the tone that goes with it. */
export function HCardHead({ icon, label, tone, aside }: { icon: IconName; label: string; tone?: string; aside?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-ink-2">
      <span aria-hidden="true" style={tone ? ({ color: tone } as CSSProperties) : undefined} className="flex">
        <HealthIcon name={icon} size={18} />
      </span>
      <span className="text-sm font-medium">{label}</span>
      {aside && <span className="ml-auto text-sm">{aside}</span>}
    </div>
  )
}

/** A figure with its unit and, below it, what it is. */
export function HFigure({ value, unit, label }: { value: string; unit?: string; label?: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5">
      <span className="type-greeting tabular-nums">{value}</span>
      {unit && <span className="text-ink-2">{unit}</span>}
      {label && <span className="basis-full text-sm text-ink-2">{label}</span>}
    </p>
  )
}

/** A bar for how far along something is, from 0 to 1, in the colour of its part of the body. The words beside it say the same. */
export function HMeter({ label, fraction, tone = 'var(--accent)' }: { label: string; fraction: number; tone?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100)
  return (
    <Meter aria-label={label} value={pct} minValue={0} maxValue={100} className="w-full" style={{ '--meter-fill': tone } as CSSProperties}>
      <Meter.Track>
        <Meter.Fill />
      </Meter.Track>
    </Meter>
  )
}

/** A small tile with one reading. */
export function HStat({ icon, label, value, tone, onClick }: { icon: IconName; label: string; value: string; tone?: string; onClick?: () => void }) {
  return (
    <HCard onClick={onClick} label={onClick ? `${label}, ${value}` : undefined}>
      <HCardHead icon={icon} label={label} tone={tone} />
      <p className="mt-1.5 text-lg font-semibold tabular-nums text-ink">{value}</p>
    </HCard>
  )
}

/** A pill that says one thing. */
export function HChip({ children, tone }: { children: ReactNode; tone?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-sm text-ink">
      {tone && <span aria-hidden="true" className="size-2 rounded-full" style={{ background: tone }} />}
      {children}
    </span>
  )
}

/** A choice of one among a few, as the segmented choices of the Money side. */
export function HSegmented<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-full bg-surface-2 p-1">
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => {
            if (value === id) return
            haptics.select()
            onChange(id)
          }}
          className={`min-h-9 flex-1 rounded-full px-3 text-sm font-medium transition-colors duration-200 motion-reduce:transition-none ${
            value === id ? 'bg-btn text-btn-ink' : 'text-ink-2'
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/** A button: `solid` is the app's black pill, `soft` the grey one. At least 44 px tall. */
export function HButton({
  children,
  onClick,
  tone = 'solid',
  disabled,
  type = 'button',
  className = '',
}: {
  children: ReactNode
  onClick?: () => void
  tone?: 'solid' | 'soft'
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={() => {
        haptics.tap()
        onClick?.()
      }}
      className={`min-h-11 rounded-full px-5 font-semibold active:opacity-80 disabled:opacity-50 ${tone === 'solid' ? 'bg-btn text-btn-ink' : 'bg-surface-2 text-ink'} ${className}`}
    >
      {children}
    </button>
  )
}

/** A round icon button, as the ones at the top of the Money screens. */
export function HIconButton({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptics.tap()
        onClick()
      }}
      aria-label={label}
      disabled={disabled}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 disabled:opacity-50 [@media(hover:hover)]:hover:bg-surface-2"
    >
      <HealthIcon name={icon} size={20} />
    </button>
  )
}

/** What a screen says when there is nothing to show yet, and what to do about it. */
export function HEmpty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <HCard>
      <h2 className="font-semibold text-ink">{title}</h2>
      <p className="mt-1 text-ink-2">{text}</p>
      {action && <div className="mt-3">{action}</div>}
    </HCard>
  )
}

/** A bottom sheet with a title and a close button, on the app's own `Dialog`. `variant="page"` fills the screen. */
export function HSheet({ open, onClose, title, variant = 'sheet', fill = false, actions, className, bleed = false, children }: { open: boolean; onClose: () => void; title: string; variant?: 'sheet' | 'page'; /** With variant="page": the content is as tall as the screen, so what is last (a message box) stays at the bottom, as in a chat. */ fill?: boolean; /** Buttons in the header, before Close. */ actions?: ReactNode; /** Added to the page itself (the chat gives it its own theme). */ className?: string; /** With fill: no padding round the content, which then runs to the screen's edges (a chat); the header keeps its own. */ bleed?: boolean; children: ReactNode }) {
  const id = `hs-${title.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <Dialog open={open} onClose={onClose} labelledBy={id} variant={variant} className={className}>
      <div className={variant === 'page' ? (fill ? (bleed ? 'mx-auto flex h-dvh w-full max-w-3xl flex-col pb-[env(safe-area-inset-bottom)] pt-[max(0.75rem,env(safe-area-inset-top))]' : 'mx-auto flex h-dvh w-full max-w-xl flex-col p-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]') : 'mx-auto w-full max-w-xl p-5 pt-[max(1.25rem,env(safe-area-inset-top))]') : ''}>
        <div className={`flex items-center justify-between gap-3 ${bleed ? 'mb-1 px-4' : 'mb-3'}`}>
          <h2 id={id} className="text-xl font-semibold text-ink">
            {title}
          </h2>
          <div className="flex items-center gap-2">
            {actions}
            <HIconButton icon="close" label="Close" onClick={onClose} />
          </div>
        </div>
        {fill ? <div className="flex min-h-0 flex-1 flex-col">{children}</div> : children}
      </div>
    </Dialog>
  )
}
