import { Dumbbell, Flame, Flower2, Mountain, Route, Sunrise, Trophy, Users, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { NumberTicker } from '../components/motion/number-ticker'
import { Tabs, TabsList, TabsTrigger } from '../components/motion/tabs'
import { Progress } from '../components/ui/progress'
import { haptics } from '../health/core/haptics'
import { sounds } from '../health/core/sounds'
import { interestOf, type Person } from './data'
import { profileOf, type Activity, type Badge, type BadgeIcon, type Pt } from './profile'
import { useConnect } from './store'
import { InterestTag, PersonAvatar } from './ui'
import { WaveButton } from './WaveButton'

const ICONS: Record<BadgeIcon, LucideIcon> = { flame: Flame, sunrise: Sunrise, trophy: Trophy, route: Route, users: Users, dumbbell: Dumbbell, flower: Flower2, mountain: Mountain }
const EASE = [0.2, 0.7, 0.2, 1] as const
type Part = 'overview' | 'activity' | 'badges'

/**
 * A person in full, in the sheet that opens when someone is picked: who they are and whether they are out, how far they have moved this
 * week and in all, what they did lately with the shape of each route, and what they have earned. Three parts under one beUI Tabs strip so it
 * is never a long scroll. Wave and Message stay in reach at the bottom.
 */
export function ProfileView({ person }: { person: Person }) {
  const { openSheet, threads } = useConnect()
  const calm = useReducedMotion()
  const profile = useMemo(() => profileOf(person), [person])
  const [part, setPart] = useState<Part>('overview')
  const thread = threads.find((t) => t.kind === 'person' && t.with === person.id)
  const earned = profile.badges.filter((b) => b.earned).length

  return (
    <div className="pb-4">
      <div className="flex items-center gap-4 pt-1">
        <div className="size-[88px] shrink-0">
          <PersonAvatar person={person} size="fill" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[1.375rem] font-bold leading-tight tracking-tight">{person.name}</h2>
          <p className="truncate text-sm text-ink-2">
            {person.area} · {person.km} km away
          </p>
          <p className="mt-0.5 truncate text-sm font-medium" style={{ color: person.out ? 'var(--c-live)' : 'var(--ink-2)' }}>
            {person.status}
          </p>
        </div>
      </div>

      <p className="mt-4 text-[0.9375rem] leading-relaxed">{person.about}</p>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {person.interests.map((i) => (
          <InterestTag key={i} id={i} />
        ))}
        <span className="ml-1 text-xs text-ink-2">Since {profile.since}</span>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <WaveButton id={person.id} name={person.name} />
        {thread && (
          <button type="button" onClick={() => openSheet('thread', thread.id)} className="min-h-10 rounded-full px-4 text-sm font-medium shadow-[inset_0_0_0_1px_var(--ring)] active:opacity-70">
            Message
          </button>
        )}
        <span className="ml-auto text-sm font-semibold tabular-nums text-[var(--c-accent)]">{person.fit}% match</span>
      </div>

      <Tabs<string>
        className="ai-scope mt-5"
        variant="segment"
        sound={sounds.enabled()}
        value={part}
        onValueChange={(v) => {
          haptics.select()
          setPart(v as Part)
        }}
      >
        <TabsList aria-label="Parts of the profile" className="w-full bg-surface-2">
          <TabsTrigger value="overview" className="min-h-10 flex-1 text-sm">
            Overview
          </TabsTrigger>
          <TabsTrigger value="activity" className="min-h-10 flex-1 text-sm">
            Activity
          </TabsTrigger>
          <TabsTrigger value="badges" className="min-h-10 flex-1 text-sm">
            Badges {earned}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={part}
          className="mt-5"
          initial={calm ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={calm ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: EASE }}
        >
          {part === 'overview' && <Overview person={person} />}
          {part === 'activity' && <Activities person={person} />}
          {part === 'badges' && <Badges person={person} />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function Overview({ person }: { person: Person }) {
  const p = useMemo(() => profileOf(person), [person])
  const calm = useReducedMotion()
  const color = interestOf(p.distanceKind).color
  const max = Math.max(...p.week, 1)
  const avg = p.week.reduce((a, b) => a + b, 0) / p.week.length
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-x-6 gap-y-5">
        <Stat label="km this week" value={p.weekKm} decimals={1} />
        <Stat label="km this month" value={p.monthKm} />
        <Stat label="day streak" value={p.streak} hint={`Best ${p.bestStreak}`} />
        <Stat label="km in all" value={p.totalKm} hint={`Longest ${p.longestKm} km`} />
      </div>

      <section aria-label="The last seven days">
        <h3 className="mb-3 text-sm font-semibold text-ink-2">The last seven days</h3>
        <div className="relative flex h-32 items-end gap-2">
          {/* Their usual day, as a dashed line across. */}
          <span className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--ring)]" style={{ bottom: `${(avg / max) * 100 * 0.82 + 18}px` }} aria-hidden="true" />
          {p.week.map((km, i) => {
            const today = i === p.week.length - 1
            return (
              <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                <span className="text-[0.6875rem] tabular-nums text-ink-2">{km > 0 ? km : ''}</span>
                <motion.span
                  className="w-[68%] rounded-full"
                  style={{ background: today ? color : `color-mix(in oklab, ${color} 30%, var(--surface-2))`, minHeight: 6, originY: 1 }}
                  initial={calm ? false : { height: 6 }}
                  animate={{ height: `${Math.max(6, (km / max) * 82)}%` }}
                  transition={{ type: 'spring', stiffness: 160, damping: 20, delay: calm ? 0 : i * 0.05 }}
                />
                <span className={`text-[0.6875rem] ${today ? 'font-semibold text-ink' : 'text-ink-2'}`}>{p.days[i]}</span>
              </div>
            )
          })}
        </div>
      </section>

      <section aria-label="Where they usually are">
        <h3 className="mb-1 text-sm font-semibold text-ink-2">Where they usually are</h3>
        <ul>
          {person.usual.map((u) => {
            const [when, where] = u.split(' · ')
            return (
              <li key={u} className="flex items-baseline justify-between gap-4 border-t border-[var(--line)] py-3 first:border-t-0">
                <span className="text-sm text-ink-2">{when}</span>
                <span className="min-w-0 truncate text-right text-[0.9375rem] font-medium">{where}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="rounded-2xl bg-[var(--c-accent-soft)] p-4">
        <p className="text-sm font-semibold text-[var(--c-accent)]">What you share</p>
        <p className="mt-0.5 text-[0.9375rem]">{person.match}</p>
        <p className="mt-1 text-sm text-ink-2">{person.mutual === 0 ? 'No one you both know yet.' : `${person.mutual} ${person.mutual === 1 ? 'person' : 'people'} you both know.`}</p>
      </section>
    </div>
  )
}

function Stat({ label, value, decimals = 0, hint }: { label: string; value: number; decimals?: number; hint?: string }) {
  return (
    <div>
      <p className="text-[2rem] font-bold leading-none tracking-tight">
        <NumberTicker value={value} decimals={decimals} locale />
      </p>
      <p className="mt-1.5 text-sm text-ink-2">{label}</p>
      {hint && <p className="text-xs text-ink-2">{hint}</p>}
    </div>
  )
}

function Activities({ person }: { person: Person }) {
  const p = useMemo(() => profileOf(person), [person])
  return (
    <ul>
      {p.recent.map((a, i) => (
        <ActivityRow key={a.id} a={a} first={i === 0} index={i} />
      ))}
      <li className="border-t border-[var(--line)] pt-3 text-center text-sm text-ink-2">
        {p.sessions} sessions in the last 30 days
      </li>
    </ul>
  )
}

/** The shape of a route, drawn in as the row comes up, with a dot at each end. */
function RouteThumb({ route, color }: { route: Pt[]; color: string }) {
  const calm = useReducedMotion()
  const W = 120
  const H = 76
  const pts = route.map(([x, y]) => [x * W, y * H] as const)
  let d = `M${pts[0][0]} ${pts[0][1]}`
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2
    const my = (pts[i][1] + pts[i + 1][1]) / 2
    d += ` Q${pts[i][0]} ${pts[i][1]} ${mx} ${my}`
  }
  d += ` L${pts[pts.length - 1][0]} ${pts[pts.length - 1][1]}`
  const start = pts[0]
  const end = pts[pts.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-[76px] w-[120px] shrink-0 rounded-2xl bg-surface-2" aria-hidden="true">
      <g stroke="var(--ink)" strokeOpacity="0.07" strokeWidth="3" strokeLinecap="round">
        <path d={`M0 ${H * 0.35} H${W}`} />
        <path d={`M${W * 0.55} 0 V${H}`} />
      </g>
      <motion.path d={d} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: calm ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: 'easeOut' }} />
      <circle cx={start[0]} cy={start[1]} r="3.5" fill="var(--surface)" stroke={color} strokeWidth="2" />
      <motion.circle cx={end[0]} cy={end[1]} r="4" fill={color} initial={{ scale: calm ? 1 : 0 }} animate={{ scale: 1 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} transition={{ delay: calm ? 0 : 1, type: 'spring', stiffness: 400, damping: 16 }} />
    </svg>
  )
}

function ActivityRow({ a, first, index }: { a: Activity; first: boolean; index: number }) {
  const calm = useReducedMotion()
  const color = interestOf(a.kind).color
  return (
    <motion.li
      className={`flex items-center gap-4 py-4 ${first ? '' : 'border-t border-[var(--line)]'}`}
      initial={calm ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: calm ? 0 : index * 0.07, duration: 0.3, ease: EASE }}
    >
      {a.route ? (
        <RouteThumb route={a.route} color={color} />
      ) : (
        <span className="flex h-[76px] w-[120px] shrink-0 items-center justify-center rounded-2xl" style={{ background: `color-mix(in oklab, ${color} 14%, var(--surface))`, color }} aria-hidden="true">
          {a.kind === 'yoga' ? <Flower2 size={30} /> : <Dumbbell size={30} />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink-2">{a.when}</p>
        <p className="truncate font-semibold">{a.title}</p>
        <p className="truncate text-sm text-ink-2">{a.place}</p>
        <p className="mt-1 text-sm tabular-nums">
          {a.km !== undefined && <span className="font-semibold">{a.km} km</span>}
          {a.km !== undefined && <span className="text-ink-2"> · </span>}
          <span className="text-ink-2">{a.minutes} min</span>
          {a.pace && <span className="text-ink-2"> · {a.pace}</span>}
        </p>
      </div>
    </motion.li>
  )
}

function Badges({ person }: { person: Person }) {
  const p = useMemo(() => profileOf(person), [person])
  const calm = useReducedMotion()
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6">
      {p.badges.map((b, i) => (
        <motion.li
          key={b.id}
          initial={calm ? false : { opacity: 0, scale: 0.9, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20, delay: calm ? 0 : i * 0.06 }}
        >
          <BadgeTile badge={b} />
        </motion.li>
      ))}
    </ul>
  )
}

function BadgeTile({ badge }: { badge: Badge }) {
  const Icon = ICONS[badge.icon]
  return (
    <div className={badge.earned ? '' : 'opacity-70'}>
      <span
        className="flex size-14 items-center justify-center rounded-full"
        style={
          badge.earned
            ? { background: 'linear-gradient(145deg, color-mix(in oklab, var(--c-sun) 55%, white), var(--c-sun))', color: '#3a2600', boxShadow: '0 8px 18px color-mix(in oklab, var(--c-sun) 40%, transparent)' }
            : { background: 'var(--surface-2)', color: 'var(--ink-2)' }
        }
      >
        <Icon size={26} aria-hidden="true" />
      </span>
      <p className="mt-2.5 text-[0.9375rem] font-semibold leading-tight">{badge.label}</p>
      <p className="mt-0.5 text-sm leading-snug text-ink-2">{badge.detail}</p>
      {!badge.earned && badge.progress && (
        <div className="mt-2">
          <Progress value={(badge.progress.have / badge.progress.need) * 100} aria-label={`${badge.progress.have} of ${badge.progress.need} ${badge.progress.unit}`} className="h-1.5 bg-[var(--surface-2)] [&_[data-slot=progress-indicator]]:bg-[var(--c-accent)]" />
          <p className="mt-1 text-xs tabular-nums text-ink-2">
            {badge.progress.have} of {badge.progress.need} {badge.progress.unit}
          </p>
        </div>
      )}
      {badge.earned && <p className="mt-1 text-xs font-medium text-[color-mix(in_oklab,var(--c-sun)_60%,var(--ink))]">Earned</p>}
    </div>
  )
}
