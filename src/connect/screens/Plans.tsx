import { motion, useReducedMotion } from 'motion/react'
import { useMemo, useState, type CSSProperties } from 'react'
import { AvatarGroup } from '../../components/motion/avatar-group'
import { BouncyAccordion } from '../../components/motion/bouncy-accordion'
import { Tabs, TabsList, TabsTrigger } from '../../components/motion/tabs'
import { Badge } from '../../components/ui/badge'
import RouteCard from '../../components/ui/kokonut-ai-order-status'
import { Progress } from '../../components/ui/progress'
import { haptics } from '../../health/core/haptics'
import { sounds } from '../../health/core/sounds'
import { dayLabel, interestOf, PLANS, personById, THREADS, type Plan } from '../data'
import { useConnect } from '../store'
import { JoinButton } from '../WaveButton'

/**
 * Plans: the groups that meet near you. The day is picked from a strip of beUI Tabs; what you are going to leads as a route card; and each
 * plan is a row of beUI's Bouncy Accordion that opens in place to say more (shadcn's Badge for how hard it is, its Progress for how full it
 * is, who is going, and Join). One row is open at a time, and "Full details" opens the sheet with everything.
 */
export default function Plans() {
  const { filter, openSheet, joined } = useConnect()
  const calm = useReducedMotion()
  const [day, setDay] = useState<'all' | number>('all')
  const [open, setOpen] = useState<string | null>(null)

  const all = useMemo(() => PLANS.filter((p) => filter === 'all' || p.interest === filter).sort((a, b) => a.day - b.day || a.time.localeCompare(b.time)), [filter])
  const days = useMemo(() => [...new Set(all.map((p) => p.day))], [all])
  const list = day === 'all' ? all : all.filter((p) => p.day === day)
  const shownDays = [...new Set(list.map((p) => p.day))]
  const next = all.find((p) => joined.has(p.id))
  const nextThread = next ? THREADS.find((t) => t.kind === 'group' && t.with === next.id) : undefined
  // A day picked and then left empty by another filter goes back to all of them.
  const picked = day === 'all' || days.includes(day) ? day : 'all'

  return (
    <div className="space-y-6">
      <Tabs<string>
        className="ai-scope -mx-1"
        variant="pill"
        sound={sounds.enabled()}
        value={String(picked)}
        onValueChange={(v) => {
          haptics.select()
          setDay(v === 'all' ? 'all' : Number(v))
          setOpen(null)
        }}
      >
        <TabsList aria-label="Day" className="max-w-full">
          <TabsTrigger value="all" className="min-h-10 px-4 text-sm">
            All week
          </TabsTrigger>
          {days.map((d) => (
            <TabsTrigger key={d} value={String(d)} className="min-h-10 px-4 text-sm">
              {dayLabel(d)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {next && (
        // The next plan you are going to, as a route from you to the meeting point.
        <RouteCard
          stop={{
            title: next.place.split(',')[0],
            code: next.time,
            who: next.host,
            detail: next.level,
            value: Math.max(1, Math.round(next.km * 12)),
            unit: 'min walk',
            progress: 0.3,
            caption: `${dayLabel(next.day)} · ${next.title}`,
            status: 'Going',
          }}
          onMessage={nextThread ? () => openSheet('thread', nextThread.id) : undefined}
        />
      )}

      {list.length === 0 && <p className="text-sm text-ink-2">Nothing planned for this activity yet.</p>}

      {shownDays.map((d, gi) => {
        const group = list.filter((p) => p.day === d)
        return (
          <motion.section
            key={d}
            aria-label={dayLabel(d)}
            initial={calm ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: calm ? 0 : gi * 0.06, duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {picked === 'all' && <h2 className="mb-3 text-sm font-semibold text-ink-2">{dayLabel(d)}</h2>}
            <div className="ai-scope">
              <BouncyAccordion
                value={group.some((p) => p.id === open) ? open : null}
                onValueChange={(v) => {
                  haptics.select()
                  setOpen(v)
                }}
                items={group.map((p) => ({ id: p.id, title: <Heading plan={p} />, description: <Body plan={p} onOpen={() => openSheet('plan', p.id)} /> }))}
              />
            </div>
          </motion.section>
        )
      })}
    </div>
  )
}

/** What a row says while closed: when, what, and where, with a stripe in the colour of the activity. */
function Heading({ plan }: { plan: Plan }) {
  const { joined } = useConnect()
  const color = interestOf(plan.interest).color
  return (
    <span className="flex min-w-0 items-center gap-3 py-1">
      <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
      <span className="min-w-0 text-left">
        <span className="block text-sm font-semibold tabular-nums" style={{ color: `color-mix(in oklab, ${color} 70%, var(--ink))` }}>
          {plan.time}
          {joined.has(plan.id) && <span className="ml-2 font-medium text-[var(--c-live)]">Going</span>}
        </span>
        <span className="block truncate text-[1.0625rem] font-semibold leading-snug">{plan.title}</span>
        <span className="block truncate text-sm font-normal text-ink-2">
          {plan.place.split(',')[0]} · {plan.km} km
        </span>
      </span>
    </span>
  )
}

/** What opens: the plan in a few lines, how full it is, who is going, and Join. */
function Body({ plan, onOpen }: { plan: Plan; onOpen: () => void }) {
  const { joined } = useConnect()
  const color = interestOf(plan.interest).color
  const going = plan.going.length + (joined.has(plan.id) ? 1 : 0)
  return (
    <div className="space-y-4 pt-1" style={{ '--bar': color } as CSSProperties}>
      <p className="text-[0.9375rem] leading-relaxed text-ink">{plan.detail}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="border-[var(--ring)] text-ink">
          {plan.level}
        </Badge>
        <Badge variant="secondary" className="bg-surface-2 text-ink-2">
          {interestOf(plan.interest).label}
        </Badge>
        <Badge variant="secondary" className="bg-surface-2 text-ink-2">
          Hosted by {plan.host.split(' ')[0]}
        </Badge>
      </div>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between text-sm">
          <span className="text-ink-2">{plan.spots - going} places left</span>
          <span className="tabular-nums text-ink-2">
            {going} of {plan.spots}
          </span>
        </div>
        <Progress
          value={(going / plan.spots) * 100}
          aria-label={`${going} of ${plan.spots} places taken`}
          className="h-1.5 bg-[color-mix(in_oklab,var(--bar)_18%,transparent)] [&_[data-slot=progress-indicator]]:bg-[var(--bar)]"
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <AvatarGroup size="sm" max={4} members={plan.going.map((id) => ({ id, name: personById(id)?.name ?? id }))} className="ai-scope" />
        <div className="flex items-center gap-2">
          <button type="button" onClick={onOpen} className="min-h-10 rounded-full px-3 text-sm font-medium text-ink-2 active:opacity-60">
            Full details
          </button>
          <JoinButton id={plan.id} title={plan.title} />
        </div>
      </div>
    </div>
  )
}
