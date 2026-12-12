import { ChevronUp, MapPin } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { AnimatedKindIcon, KIND_VERB } from './activityIcons'
import { interestOf, type Person } from './data'
import { profileOf } from './profile'
import { PersonAvatar } from './ui'
import { WaveButton } from './WaveButton'

const SPRING = { type: 'spring', stiffness: 380, damping: 34, mass: 0.9 } as const

/**
 * The person picked on the Map tab, as a small card over the bottom bar: their photo and name with a Wave button, and under them what they do
 * and their streak. Tap it and it opens smoothly upward into a short profile (about, where they usually are, how far they move) with a button to
 * the full profile. Tap again to fold it away.
 */
export function PersonDock({ person, onOpenProfile }: { person: Person; onOpenProfile: () => void }) {
  const calm = useReducedMotion()
  const [open, setOpen] = useState(false)
  const profile = useMemo(() => profileOf(person), [person])
  const t = calm ? { duration: 0 } : SPRING

  return (
    <motion.div layout transition={t} className="glass-card glass-blur pointer-events-auto mx-auto flex max-w-[22rem] flex-col overflow-hidden rounded-3xl" style={{ borderRadius: 24 }}>
      <div className="flex items-center gap-3 p-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? `Fold ${person.name}'s profile` : `Open ${person.name}'s profile`}
          className="flex min-w-0 flex-1 items-center gap-3 text-start outline-none focus-visible:ring-2"
        >
          <motion.span layout="position" transition={t} className="size-12 shrink-0">
            <PersonAvatar person={person} size="fill" />
          </motion.span>
          <motion.span layout="position" transition={t} className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{person.name}</span>
            <span className="block truncate text-sm text-ink-2">
              {person.km} km · {person.out ? 'Out now' : 'Usually out later'}
            </span>
          </motion.span>
          <motion.span animate={{ rotate: open ? 180 : 0 }} transition={t} className="shrink-0 text-ink-2" aria-hidden="true">
            <ChevronUp size={20} />
          </motion.span>
        </button>
        <WaveButton id={person.id} name={person.name} />
      </div>

      <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
        {person.interests.map((id) => {
          const color = interestOf(id).color
          return (
            <span
              key={id}
              className="inline-flex items-center gap-1.5 rounded-full py-1 pe-3 ps-2 text-[0.8125rem] font-semibold"
              style={{ background: `color-mix(in oklab, ${color} 16%, transparent)`, color: `color-mix(in oklab, ${color} 72%, var(--ink))` }}
            >
              <AnimatedKindIcon kind={id} size={16} />
              {KIND_VERB[id]}
            </span>
          )
        })}
        <span className="ms-auto inline-flex items-center gap-1.5 rounded-full py-1 pe-3 ps-2 text-[0.8125rem] font-semibold text-[#d9480f]" style={{ background: 'color-mix(in oklab, #ff7a1a 16%, transparent)' }}>
          <AnimatedKindIcon kind="streak" size={16} />
          <span className="tabular-nums">{profile.streak}</span>
          <span className="font-medium opacity-80">day streak</span>
        </span>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="more"
            initial={calm ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={calm ? undefined : { height: 0, opacity: 0 }}
            transition={calm ? { duration: 0 } : { height: SPRING, opacity: { duration: 0.2, delay: 0.05 } }}
            className="overflow-hidden"
          >
            <div className="max-h-[42dvh] overflow-y-auto overscroll-contain border-t border-[var(--glass-border)] px-3.5 pb-3.5 pt-3">
              <p className="text-[0.9375rem] leading-relaxed">{person.about}</p>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  { n: profile.weekKm, l: 'km this week' },
                  { n: profile.monthKm, l: 'km this month' },
                  { n: profile.totalKm, l: 'km in all' },
                ].map((s) => (
                  <div key={s.l} className="rounded-2xl bg-[var(--cg-inset)] px-1 py-2 shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.05)]">
                    <p className="text-lg font-bold leading-none tabular-nums">{s.n.toLocaleString()}</p>
                    <p className="mt-1 text-[0.6875rem] text-ink-2">{s.l}</p>
                  </div>
                ))}
              </div>

              <ul className="mt-3 space-y-1.5">
                {person.usual.slice(0, 2).map((u) => (
                  <li key={u} className="flex items-center gap-2 text-sm text-ink-2">
                    <MapPin size={14} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{u}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={onOpenProfile}
                className="mt-3.5 flex min-h-11 w-full items-center justify-center rounded-full bg-[var(--ink)] px-4 text-sm font-semibold text-[var(--bg)] outline-none transition-transform focus-visible:ring-2 active:scale-[0.98]"
              >
                View full profile
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
