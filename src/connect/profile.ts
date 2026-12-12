import { interestOf, PLANS, type InterestId, type Person } from './data'

/**
 * What a person's full profile shows: how far they have moved, what they did lately, and what they have earned. There is no server yet, so it
 * is made up from the person (their activities, their name) and is always the same for the same person: the same figures on every visit.
 */
export type BadgeIcon = 'flame' | 'sunrise' | 'trophy' | 'route' | 'users' | 'dumbbell' | 'flower' | 'mountain'

export interface Badge {
  id: string
  icon: BadgeIcon
  label: string
  detail: string
  earned: boolean
  /** For one not earned yet: how far along. */
  progress?: { have: number; need: number; unit: string }
}

export type Pt = [number, number]

export interface Activity {
  id: string
  kind: InterestId
  title: string
  place: string
  /** Distance in km, for the ones that cover ground. */
  km?: number
  minutes: number
  when: string
  /** The shape of the route, in a unit square, for the ones that cover ground. */
  route?: Pt[]
  /** Minutes per km, for the ones that cover ground. */
  pace?: string
}

export interface Profile {
  /** Km on each of the last seven days, today last. */
  week: number[]
  days: string[]
  weekKm: number
  monthKm: number
  totalKm: number
  streak: number
  bestStreak: number
  sessions: number
  longestKm: number
  since: string
  distanceKind: InterestId
  recent: Activity[]
  badges: Badge[]
}

function rng(name: string) {
  let h = 1779033703
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 3432918353)
  let a = (h ^ (h >>> 16)) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SINCE = ['Jan 2025', 'Mar 2025', 'Jun 2025', 'Sep 2025', 'Nov 2025', 'Feb 2026']
/** A typical weekly distance for the way a person moves most. */
const BASE: Partial<Record<InterestId, number>> = { running: 30, walking: 22, other: 48 }
const VERB: Record<string, string> = { running: 'run', walking: 'walk', other: 'ride' }

function routeOf(rand: () => number): Pt[] {
  const pts: Pt[] = []
  let y = 0.55 + rand() * 0.3
  for (let i = 0; i < 7; i++) {
    y = Math.min(0.9, Math.max(0.1, y + (rand() - 0.5) * 0.5))
    pts.push([0.06 + (i / 6) * 0.88, y])
  }
  return pts
}

export function profileOf(person: Person, now = new Date()): Profile {
  const rand = rng(person.name)
  const distanceKind: InterestId = person.interests.find((i) => i === 'running' || i === 'walking' || i === 'other') ?? 'walking'
  const base = (BASE[distanceKind] ?? 20) * (0.7 + (person.fit / 100) * 0.6)

  const days: string[] = []
  const week: number[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    days.push(i === 0 ? 'Today' : DAYS[d.getDay()])
    // Most days are active, one or two are rest days.
    const rest = rand() < 0.2
    week.push(rest ? 0 : Math.round((base / 5) * (0.5 + rand() * 1.1) * 10) / 10)
  }
  const weekKm = Math.round(week.reduce((a, b) => a + b, 0) * 10) / 10
  const monthKm = Math.round(weekKm * (3.4 + rand() * 0.9))
  const bestStreak = 6 + Math.floor(rand() * 40)
  const streak = Math.max(1, Math.min(bestStreak, Math.floor(rand() * 21) + 2))
  const totalKm = Math.round(monthKm * (7 + rand() * 12))
  const longestKm = Math.round((distanceKind === 'other' ? 32 : distanceKind === 'running' ? 12 + rand() * 12 : 8 + rand() * 8) * 10) / 10
  const sessions = 14 + Math.floor(rand() * 24)

  // The last few things they did, from where they usually are.
  const recent: Activity[] = person.usual.slice(0, 2).map((u, i) => {
    const [when, where] = u.split(' · ')
    const kind = person.interests[i % person.interests.length]
    return { when, where, kind, i }
  }).concat(person.interests.length > 1 ? [{ when: 'Sat 7:30 am', where: 'Home', kind: person.interests[1], i: 2 }] : []).map(({ kind, where, i }) => {
    const moves = kind === 'running' || kind === 'walking' || kind === 'other'
    const km = moves ? Math.round((kind === 'running' ? 5 + rand() * 6 : kind === 'other' ? 18 + rand() * 20 : 3 + rand() * 4) * 10) / 10 : undefined
    const minutes = moves && km ? Math.round(km * (kind === 'running' ? 5.6 : kind === 'other' ? 2.6 : 11.5)) : 45 + Math.floor(rand() * 30)
    const paceMin = moves && km ? minutes / km : 0
    return {
      id: `${person.id}-${i}`,
      kind,
      title: moves ? `${['Morning', 'Evening', 'Easy', 'Steady'][Math.floor(rand() * 4)]} ${VERB[kind] ?? 'walk'}` : kind === 'yoga' ? 'Yoga session' : 'Strength session',
      place: where,
      km,
      minutes,
      when: ['Yesterday', '2 days ago', 'Last Sat'][i] ?? 'Last week',
      route: moves ? routeOf(rand) : undefined,
      pace: moves && km ? `${Math.floor(paceMin)}:${String(Math.round((paceMin % 1) * 60)).padStart(2, '0')} /km` : undefined,
    }
  })

  const hosts = PLANS.filter((p) => p.host === person.name).length
  const list: Badge[] = [
    { id: 'streak', icon: 'flame', label: '7-day streak', detail: 'Moved every day for a week', earned: bestStreak >= 7, progress: bestStreak >= 7 ? undefined : { have: bestStreak, need: 7, unit: 'days' } },
    { id: 'early', icon: 'sunrise', label: 'Early bird', detail: 'Out before 7 am, ten times', earned: person.usual.some((u) => /\b[56]:\d\d am/.test(u)) },
    { id: 'century', icon: 'trophy', label: 'Century month', detail: '100 km in a month', earned: monthKm >= 100, progress: monthKm >= 100 ? undefined : { have: monthKm, need: 100, unit: 'km' } },
    { id: 'longest', icon: 'mountain', label: distanceKind === 'other' ? 'Metric century' : '10 K', detail: distanceKind === 'other' ? 'One ride of 100 km' : 'One go of 10 km or more', earned: distanceKind === 'other' ? false : longestKm >= 10, progress: distanceKind === 'other' ? { have: Math.round(longestKm), need: 100, unit: 'km' } : longestKm >= 10 ? undefined : { have: Math.round(longestKm), need: 10, unit: 'km' } },
    { id: 'host', icon: 'users', label: 'Group host', detail: hosts ? `Hosts ${hosts} ${hosts === 1 ? 'plan' : 'plans'} near you` : 'Host a plan for others', earned: hosts > 0 },
    ...(person.interests.includes('gym') ? [{ id: 'gym', icon: 'dumbbell' as const, label: 'Regular lifter', detail: '12 weeks in a row, three sessions a week', earned: person.fit > 80 }] : []),
    ...(person.interests.includes('yoga') ? [{ id: 'yoga', icon: 'flower' as const, label: 'Calm practice', detail: '30 yoga sessions', earned: sessions >= 25, progress: sessions >= 25 ? undefined : { have: sessions, need: 30, unit: 'sessions' } }] : []),
  ]
  const badges = list.sort((a, b) => Number(b.earned) - Number(a.earned))

  return { week, days, weekKm, monthKm, totalKm, streak, bestStreak, sessions, longestKm, since: SINCE[Math.floor(rand() * SINCE.length)], distanceKind, recent, badges }
}

export const kindColor = (k: InterestId) => interestOf(k).color
