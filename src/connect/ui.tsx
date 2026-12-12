import { useState, type CSSProperties, type ReactNode } from 'react'
import { Avatar } from '../components/motion/avatar-group'
import { INTERESTS, interestOf, photoOf, type InterestId, type Person } from './data'

/** A steady number from a name, so a person's picture never changes between visits. */
function seed(name: string, salt: number) {
  let h = salt
  for (const c of name) h = (h * 33 + c.charCodeAt(0)) >>> 0
  return h
}

/**
 * A person with no photo yet: a soft picture made from the colours of what they do, laid out differently for each name (two glows over a
 * base, as light through frosted glass), with their initials on it. A green dot says they are out now. `size` is in px, or "fill" to take
 * the size of the box it is in. `ring` draws a halo, for the one that is picked.
 */
export function PersonAvatar({ person, size = 44, ring = false }: { person: Person; size?: number | 'fill'; ring?: boolean }) {
  const [a, b] = person.interests
  const c1 = interestOf(a).color
  const c2 = interestOf(b ?? a).color
  const x1 = 15 + (seed(person.name, 1) % 40)
  const y1 = 10 + (seed(person.name, 2) % 35)
  const x2 = 50 + (seed(person.name, 3) % 45)
  const y2 = 55 + (seed(person.name, 4) % 40)
  const px = size === 'fill' ? undefined : size
  // The photo, if it loads; the soft picture with initials is what is under it, and stays if the photo cannot be fetched (offline).
  const [broken, setBroken] = useState(false)
  return (
    <span className="relative inline-flex shrink-0" style={size === 'fill' ? { width: '100%', height: '100%' } : { width: px, height: px }}>
      <span
        className="flex size-full items-center justify-center rounded-full font-semibold"
        style={{
          background: `radial-gradient(circle at ${x1}% ${y1}%, color-mix(in oklab, ${c1} 55%, white) 0%, transparent 62%), radial-gradient(circle at ${x2}% ${y2}%, ${c2} 0%, transparent 70%), color-mix(in oklab, ${c1} 85%, black)`,
          color: 'rgb(255 255 255 / 0.94)',
          fontSize: px ? px * 0.34 : undefined,
          boxShadow: ring ? `0 0 0 3px var(--bg), 0 0 0 5px ${c1}` : undefined,
          containerType: 'inline-size',
        }}
        aria-hidden="true"
      >
        <span style={{ fontSize: px ? undefined : '34cqw' }}>{person.name.split(' ').slice(0, 2).map((w) => w[0]).join('')}</span>
      </span>
      {!broken && person.id !== 'me' && (
        <img
          src={photoOf(person.id)}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setBroken(true)}
          className="absolute inset-0 size-full rounded-full object-cover"
          style={{ boxShadow: ring ? `0 0 0 3px var(--bg), 0 0 0 5px ${c1}` : undefined }}
        />
      )}
      {person.out && (
        <span
          className="absolute bottom-[4%] right-[4%] size-[22%] min-h-2.5 min-w-2.5 rounded-full border-2 border-[var(--bg)]"
          style={{ background: 'var(--c-live)' }}
          role="img"
          aria-label="Out now"
        />
      )}
    </span>
  )
}

/** beUI's Avatar for people in a group, so a row of them can fan out. */
export const GroupAvatar = Avatar

export function InterestTag({ id, className = '' }: { id: InterestId; className?: string }) {
  const i = interestOf(id)
  const style = { '--tag': i.color } as CSSProperties
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[color-mix(in_oklab,var(--tag)_70%,var(--ink))] bg-[color-mix(in_oklab,var(--tag)_13%,var(--surface))] ${className}`}
      style={style}
    >
      <span className="size-1.5 rounded-full" style={{ background: i.color }} aria-hidden="true" />
      {i.label}
    </span>
  )
}

export const INTEREST_IDS = INTERESTS.map((i) => i.id)

/** A titled block of a page: the title in the page's voice, an optional action at its right. */
export function Block({ title, hint, action, children, className = '' }: { title: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="type-title text-[1.25rem]">{title}</h2>
          {hint && <p className="mt-0.5 text-sm text-ink-2">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
