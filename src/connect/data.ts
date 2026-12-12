/**
 * Sample people, plans and chats for Connect. Nothing here comes from a server yet: it is made-up data so the screens can be seen and
 * judged before there is a backend. Every figure is relative to "you" (Bandra, Mumbai), and days are counted from today.
 */
export type InterestId = 'running' | 'walking' | 'yoga' | 'gym' | 'other'

export interface Interest {
  id: InterestId
  label: string
  /** The colour of this kind of activity: its pin ring, its tag and the stripe on a plan. */
  color: string
}

export const INTERESTS: Interest[] = [
  { id: 'running', label: 'Running', color: 'oklch(62% 0.22 25)' },
  { id: 'walking', label: 'Walking', color: 'oklch(72% 0.18 195)' },
  { id: 'yoga', label: 'Yoga', color: 'oklch(78% 0.18 75)' },
  { id: 'gym', label: 'Gym', color: 'oklch(70% 0.18 155)' },
  { id: 'other', label: 'Other', color: 'oklch(58% 0 0)' },
]
export const interestOf = (id: InterestId): Interest => INTERESTS.find((i) => i.id === id) ?? INTERESTS[0]

export interface Person {
  id: string
  name: string
  area: string
  /** How far from you, in km, and the direction (degrees clockwise from north) the pin is drawn in. */
  km: number
  bearing: number
  interests: InterestId[]
  /** One line on how they move, in their own words. */
  about: string
  /** Why this person is shown to you: what you have in common. */
  match: string
  /** Out right now, or the next time they are usually out. */
  status: string
  out: boolean
  /** The usual place and time, for the profile. */
  usual: string[]
  /** Percent of what you share. */
  fit: number
  /** People you both know of. */
  mutual: number
}

export const PEOPLE: Person[] = [
  {
    id: 'meera', name: 'Meera Nair', area: 'Bandra West', km: 0.4, bearing: 305,
    interests: ['running', 'yoga'], about: 'Easy 5 km before work, yoga on the roof on weekends.',
    match: 'You both run 5 km on Sunday mornings', status: 'Out now · Carter Road', out: true,
    usual: ['Sun 6:30 am · Carter Road', 'Wed 6:15 am · Bandstand'], fit: 94, mutual: 3,
  },
  {
    id: 'kabir', name: 'Kabir Shah', area: 'Bandra West', km: 0.9, bearing: 20,
    interests: ['gym', 'running'], about: 'Strength three days a week. Looking for someone to spot.',
    match: 'Same gym, same evening slot', status: 'Usually out at 7 pm', out: false,
    usual: ['Mon, Wed, Fri 7:00 pm · Cult Bandra'], fit: 88, mutual: 1,
  },
  {
    id: 'sana', name: 'Sana Qureshi', area: 'Khar West', km: 1.6, bearing: 75,
    interests: ['walking', 'yoga'], about: 'Long evening walks, slow pace, lots of chat.',
    match: 'Walks the same stretch most evenings', status: 'Out now · Joggers Park', out: true,
    usual: ['Daily 6:00 pm · Joggers Park'], fit: 81, mutual: 2,
  },
  {
    id: 'rohan', name: 'Rohan Desai', area: 'Bandra East', km: 2.3, bearing: 128,
    interests: ['running'], about: 'Training for the half marathon in January.',
    match: 'Both training for a half marathon', status: 'Usually out at 5:45 am', out: false,
    usual: ['Tue, Thu, Sat 5:45 am · Bandra Reclamation'], fit: 90, mutual: 0,
  },
  {
    id: 'joseph', name: 'Joseph D’Souza', area: 'Bandra West', km: 0.7, bearing: 195,
    interests: ['other', 'walking'], about: 'Cycles the sea-face before breakfast, then walks it slowly.',
    match: 'Cycles the same sea-face on Sundays', status: 'Sunday 7:00 am', out: false,
    usual: ['Sun 7:00 am · Bandstand cycle track', 'Sun 8:15 am · Bandstand walk'], fit: 76, mutual: 4,
  },
  {
    id: 'priya', name: 'Priya Menon', area: 'Santacruz West', km: 3.1, bearing: 345,
    interests: ['yoga', 'walking'], about: 'Vinyasa teacher. Free community class on Saturdays.',
    match: 'Teaches the yoga class you saved', status: 'Out now · Juhu', out: true,
    usual: ['Sat 7:30 am · Juhu Beach lawn'], fit: 72, mutual: 1,
  },
  {
    id: 'imran', name: 'Imran Sheikh', area: 'Bandra West', km: 1.2, bearing: 240,
    interests: ['gym', 'walking'], about: 'Back to training after a knee injury. Slow and steady.',
    match: 'Same gym, easy-pace group', status: 'Usually out at 6 am', out: false,
    usual: ['Mon to Fri 6:00 am · Cult Bandra'], fit: 79, mutual: 2,
  },
  {
    id: 'tara', name: 'Tara Kapoor', area: 'Khar West', km: 2.6, bearing: 100,
    interests: ['running', 'gym'], about: 'Intervals on Tuesdays, long run on Sundays.',
    match: 'Runs your Sunday route, a little faster', status: 'Out now · Linking Road', out: true,
    usual: ['Tue 6:00 am · Khar Gymkhana', 'Sun 6:30 am · Carter Road'], fit: 85, mutual: 3,
  },
  {
    id: 'nisha', name: 'Nisha Rao', area: 'Bandra West', km: 4.2, bearing: 270,
    interests: ['walking'], about: 'Walks with her dog every morning, new to the area.',
    match: 'New here and looking for walking company', status: 'Usually out at 6:45 am', out: false,
    usual: ['Daily 6:45 am · Bandstand'], fit: 68, mutual: 0,
  },
]
/** A sample portrait: stock pictures from randomuser.me, saved in `public/sample-people`, standing in until people add their own. */
export const photoOf = (id: string) => `${import.meta.env.BASE_URL}sample-people/${id}.jpg`
export const personById = (id: string) => PEOPLE.find((p) => p.id === id)

export interface Plan {
  id: string
  title: string
  interest: InterestId
  /** Days from today, 0 for today. */
  day: number
  time: string
  place: string
  /** Straight-line km from you. */
  km: number
  level: string
  going: string[]
  /** People who can come, in all. */
  spots: number
  host: string
  detail: string
}

export const PLANS: Plan[] = [
  {
    id: 'carter-run', title: 'Sunday long run', interest: 'running', day: 2, time: '6:30 am', place: 'Carter Road, by the amphitheatre', km: 0.5,
    level: '6 min/km, all welcome', going: ['meera', 'tara', 'rohan'], spots: 20, host: 'Tara Kapoor',
    detail: 'Eight kilometres out and back along the sea, with a coffee after. We start together and wait at each turn, so nobody runs alone.',
  },
  {
    id: 'bandstand-walk', title: 'Sea-face morning walk', interest: 'walking', day: 1, time: '6:45 am', place: 'Bandstand promenade', km: 0.8,
    level: 'Easy, about 5 km', going: ['nisha', 'sana', 'joseph'], spots: 12, host: 'Sana Qureshi',
    detail: 'A relaxed walk with stops to talk. Good for newcomers and for anyone coming back after a break.',
  },
  {
    id: 'juhu-yoga', title: 'Community yoga on the lawn', interest: 'yoga', day: 5, time: '7:30 am', place: 'Juhu Beach lawn', km: 3.1,
    level: 'Beginner friendly', going: ['priya', 'meera'], spots: 30, host: 'Priya Menon',
    detail: 'An hour of vinyasa led by Priya. Bring a mat and water. Free, and it moves indoors if it rains.',
  },
  {
    id: 'gym-buddies', title: 'Evening strength, spotters wanted', interest: 'gym', day: 0, time: '7:00 pm', place: 'Cult Bandra', km: 0.9,
    level: 'Intermediate', going: ['kabir', 'imran'], spots: 6, host: 'Kabir Shah',
    detail: 'Push day. We take turns spotting and keep a shared log. Two places left.',
  },
  {
    id: 'sea-cycle', title: 'Sunday sea-face cycle', interest: 'other', day: 2, time: '7:00 am', place: 'Bandstand cycle track', km: 0.7,
    level: 'Easy, about 10 km', going: ['joseph', 'sana'], spots: 15, host: 'Joseph D’Souza',
    detail: 'A slow ride along the sea, about ten kilometres out and back, with a stop for chai. Any bike, any speed, and we wait for everyone.',
  },
  {
    id: 'reclamation-intervals', title: 'Half marathon training: intervals', interest: 'running', day: 3, time: '5:45 am', place: 'Bandra Reclamation', km: 2.3,
    level: '5:15 to 5:45 min/km', going: ['rohan', 'tara', 'kabir'], spots: 10, host: 'Rohan Desai',
    detail: 'Six one-kilometre repeats with a two-minute jog between. Pacers for each group.',
  },
]
export const planById = (id: string) => PLANS.find((p) => p.id === id)

export interface Message {
  from: 'me' | string
  text: string
  at: string
}

export interface Thread {
  id: string
  /** A person, or a plan's group. */
  kind: 'person' | 'group'
  with: string
  unread: number
  messages: Message[]
}

export const THREADS: Thread[] = [
  {
    id: 't-meera', kind: 'person', with: 'meera', unread: 2,
    messages: [
      { from: 'meera', text: 'Hey! Saw you also do Carter Road on Sundays.', at: '8:02 am' },
      { from: 'me', text: 'Yes, around 6:30. Usually about 5 km.', at: '8:10 am' },
      { from: 'meera', text: 'Same. Want to run together this week?', at: '8:12 am' },
      { from: 'meera', text: 'I can wait at the amphitheatre.', at: '8:12 am' },
    ],
  },
  {
    id: 't-carter', kind: 'group', with: 'carter-run', unread: 5,
    messages: [
      { from: 'tara', text: 'Route is the same as last week. Water at the 4 km turn.', at: 'Yesterday' },
      { from: 'rohan', text: 'I’ll bring the pace flag.', at: 'Yesterday' },
      { from: 'meera', text: 'Anyone parking near the amphitheatre?', at: '9:40 am' },
    ],
  },
  {
    id: 't-kabir', kind: 'person', with: 'kabir', unread: 0,
    messages: [
      { from: 'me', text: 'Are you at Cult tonight?', at: 'Mon' },
      { from: 'kabir', text: 'Yes, 7. Bring a spare belt if you have one.', at: 'Mon' },
    ],
  },
]
export const threadById = (id: string) => THREADS.find((t) => t.id === id)

/** People who waved at you first, shown at the top of Chats. */
export const WAVED_AT_ME = ['sana', 'imran', 'nisha']

export const ME = { name: 'You', area: 'Bandra West, Mumbai' }

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export function dayLabel(offset: number, now = new Date()): string {
  if (offset === 0) return 'Today'
  if (offset === 1) return 'Tomorrow'
  const d = new Date(now)
  d.setDate(d.getDate() + offset)
  return DAY[d.getDay()]
}

export const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

/** A steady tint for a person with no photo, chosen from their name so it never changes between visits. */
const TINTS = ['oklch(62% 0.22 25)', 'oklch(78% 0.18 75)', 'oklch(70% 0.18 155)', 'oklch(72% 0.18 195)', 'oklch(58% 0 0)']
export function tintOf(name: string): string {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TINTS[h % TINTS.length]
}
