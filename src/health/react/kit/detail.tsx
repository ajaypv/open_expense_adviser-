/**
 * The flat, roomy layout the Sleep page set (and Heart and Activity now share): a title over a block, and under it lines with an icon, a
 * name (and a line of explanation when it needs one) and a figure on the right. No cards: space does the separating.
 */
import type { ReactNode } from 'react'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'

/** A title over a block of the page, spaced well apart from the one before. */
export function DetailBlock({ title, children, className = 'mt-10' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={className}>
      <h4 className="text-[1.375rem] font-medium leading-tight text-ink">{title}</h4>
      {children}
    </section>
  )
}

/** One line: an icon, what it is (with a line of explanation when it needs one), and its figure on the right. */
export function DetailLine({ icon, title, sub, value }: { icon: IconName; title: string; sub?: string; value: string }) {
  return (
    <div className="flex min-h-14 items-center gap-4 py-2.5">
      <span aria-hidden="true" className="flex w-7 shrink-0 justify-center text-ink-2">
        <HealthIcon name={icon} size={24} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[1.0625rem] font-medium leading-snug text-ink">{title}</p>
        {sub && <p className="text-[0.9375rem] leading-snug text-ink-2">{sub}</p>}
      </div>
      <span className="num shrink-0 text-base text-ink-2">{value}</span>
    </div>
  )
}

/** The name of a chart or a group of lines inside a block, with its icon, and a figure on the right when it has one. */
export function DetailHead({ icon, title, aside, sub }: { icon: IconName; title: string; aside?: string; sub?: string }) {
  return (
    <div className="flex items-center gap-4">
      <span aria-hidden="true" className="flex w-7 shrink-0 justify-center text-ink-2">
        <HealthIcon name={icon} size={24} />
      </span>
      <h5 className="min-w-0 flex-1 text-[1.0625rem] font-medium text-ink">{title}</h5>
      {aside && (
        <span className="num shrink-0 text-right text-[0.9375rem] leading-tight text-ink-2">
          {aside}
          {sub && <span className="block">{sub}</span>}
        </span>
      )}
    </div>
  )
}
