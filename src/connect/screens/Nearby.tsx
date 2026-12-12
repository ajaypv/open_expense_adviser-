import { motion, useReducedMotion } from 'motion/react'
import { Tabs, TabsList, TabsTrigger } from '../../components/motion/tabs'
import { AvatarGroup } from '../../components/motion/avatar-group'
import { haptics } from '../../health/core/haptics'
import { sounds } from '../../health/core/sounds'
import { dayLabel, INTERESTS, PEOPLE, PLANS, personById, type InterestId } from '../data'
import { PeopleField } from '../PeopleField'
import { useConnect } from '../store'
import { Block, InterestTag, PersonAvatar } from '../ui'
import { JoinButton, WaveButton } from '../WaveButton'

/** Nearby: the map of people around you, a way to narrow it to one kind of activity, who suits you best and what is on this week. */
export default function Nearby() {
  const { filter, setFilter, radius, openSheet, setTab } = useConnect()
  const calm = useReducedMotion()
  const people = PEOPLE.filter((p) => filter === 'all' || p.interests.includes(filter))
  const ranked = people.filter((p) => p.km <= radius).sort((a, b) => b.fit - a.fit)
  const plans = PLANS.filter((p) => filter === 'all' || p.interest === filter)
    .sort((a, b) => a.day - b.day)
    .slice(0, 4)

  return (
    <div className="space-y-7">
      <Tabs<string>
        className="ai-scope -mx-1"
        variant="pill"
        sound={sounds.enabled()}
        value={filter}
        onValueChange={(v) => {
          haptics.select()
          setFilter(v as InterestId | 'all')
        }}
      >
        <TabsList aria-label="Kind of activity" className="max-w-full">
          <TabsTrigger value="all" className="min-h-10 px-4 text-sm">
            Everyone
          </TabsTrigger>
          {INTERESTS.map((i) => (
            <TabsTrigger key={i.id} value={i.id} className="min-h-10 px-4 text-sm">
              {i.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <PeopleField people={people} />

      <Block title="Suits you best" hint={ranked.length ? 'Closest in what you do, when you do it and where.' : undefined}>
        {ranked.length === 0 ? (
          <p className="text-sm text-ink-2">Nobody within {radius} km for this. Widen the map to see more people.</p>
        ) : (
          <ul>
            {ranked.slice(0, 5).map((p, i) => (
              <motion.li
                key={p.id}
                layout={calm ? false : 'position'}
                initial={calm ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: calm ? 0 : i * 0.04, duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
                className="flex items-center gap-3 border-t border-[var(--line)] py-3.5 first:border-t-0"
              >
                <button type="button" onClick={() => openSheet('person', p.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-75">
                  <PersonAvatar person={p} size={52} />
                  <span className="min-w-0">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate font-semibold">{p.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-ink-2">{p.km} km</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-ink-2">{p.match}</span>
                    <span className="mt-1.5 flex items-center gap-1.5">
                      <span className="text-xs font-semibold tabular-nums text-[var(--c-accent)]">{p.fit}% match</span>
                      <InterestTag id={p.interests[0]} />
                    </span>
                  </span>
                </button>
                <WaveButton id={p.id} name={p.name} />
              </motion.li>
            ))}
          </ul>
        )}
      </Block>

      <Block
        title="On this week"
        hint="Groups that meet near you"
        action={
          <button type="button" onClick={() => setTab('plans')} className="rounded-full px-2 py-1 text-sm font-semibold text-[var(--c-accent)] active:opacity-60">
            See all
          </button>
        }
      >
        <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none]">
          {plans.map((pl) => {
            const color = INTERESTS.find((i) => i.id === pl.interest)?.color
            return (
              <article
                key={pl.id}
                className="relative w-[15.5rem] shrink-0 snap-start overflow-hidden rounded-3xl bg-surface p-4 shadow-[0_0_0_1px_var(--ring)]"
              >
                <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: color }} aria-hidden="true" />
                <button type="button" onClick={() => openSheet('plan', pl.id)} className="block w-full text-left active:opacity-75">
                  <p className="text-sm font-semibold tabular-nums" style={{ color: `color-mix(in oklab, ${color} 70%, var(--ink))` }}>
                    {dayLabel(pl.day)}, {pl.time}
                  </p>
                  <h3 className="mt-1 text-[1.0625rem] font-semibold leading-snug">{pl.title}</h3>
                  <p className="mt-1 truncate text-sm text-ink-2">{pl.place}</p>
                </button>
                <div className="mt-4 flex items-center justify-between gap-2">
                  <AvatarGroup
                    size="sm"
                    max={3}
                    members={pl.going.map((id) => ({ id, name: personById(id)?.name ?? id }))}
                    className="ai-scope"
                  />
                  <JoinButton id={pl.id} title={pl.title} />
                </div>
              </article>
            )
          })}
        </div>
      </Block>
    </div>
  )
}
