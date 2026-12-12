import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { type Weather } from './skyOfDay'
import { THREADS, type InterestId, type Message, type Thread } from './data'

export type ConnectTab = 'nearby' | 'map' | 'plans' | 'chats' | 'you'
export type Radius = 1 | 3 | 5

interface Api {
  tab: ConnectTab
  setTab: (tab: ConnectTab) => void
  radius: Radius
  setRadius: (r: Radius) => void
  /** The kind of activity shown, or all of them. */
  filter: InterestId | 'all'
  setFilter: (f: InterestId | 'all') => void
  /** The person picked on the map. */
  focus: string | null
  setFocus: (id: string | null) => void
  waved: ReadonlySet<string>
  toggleWave: (id: string, on?: boolean) => void
  joined: ReadonlySet<string>
  toggleJoin: (id: string, on?: boolean) => void
  /** What is open over the page: a person, a plan or a conversation. */
  sheet: { kind: 'person' | 'plan' | 'thread'; id: string } | null
  openSheet: (kind: 'person' | 'plan' | 'thread', id: string) => void
  closeSheet: () => void
  threads: Thread[]
  send: (threadId: string, text: string) => void
  read: (threadId: string) => void
  /** Settings of the profile. */
  visible: boolean
  setVisible: (on: boolean) => void
  interests: InterestId[]
  toggleInterest: (id: InterestId) => void
  /** What others see you called, the days you are usually free, and when in the day. */
  name: string
  setName: (name: string) => void
  freeDays: number[]
  toggleDay: (day: number) => void
  slot: 'early' | 'midday' | 'evening'
  setSlot: (slot: 'early' | 'midday' | 'evening') => void
  /** The sky behind the Near you page: the real time and weather (null and 'clear'), or the hour and weather you pick. */
  skyHour: number | null
  setSkyHour: (hour: number | null) => void
  skyWeather: Weather
  setSkyWeather: (weather: Weather) => void
}

const SKY_KEY = 'connect.sky'
function loadSky(): { hour: number | null; weather: Weather } {
  try {
    const v = JSON.parse(localStorage.getItem(SKY_KEY) ?? 'null')
    if (v && (v.hour === null || typeof v.hour === 'number') && ['clear', 'drizzle', 'rain', 'snow', 'fog'].includes(v.weather)) return v
  } catch {
    /* no saved choice */
  }
  return { hour: null, weather: 'clear' }
}

const Ctx = createContext<Api | null>(null)
export function useConnect(): Api {
  const v = useContext(Ctx)
  if (!v) throw new Error('useConnect needs ConnectProvider')
  return v
}

const flip = (set: ReadonlySet<string>, id: string, on?: boolean) => {
  const next = new Set(set)
  const want = on ?? !next.has(id)
  if (want) next.add(id)
  else next.delete(id)
  return next
}

/** Everything the Connect screens share. It lives only as long as Connect is open: there is no server yet, so nothing is saved. */
export function ConnectProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<ConnectTab>('nearby')
  const [radius, setRadius] = useState<Radius>(3)
  const [filter, setFilter] = useState<InterestId | 'all'>('all')
  const [focus, setFocus] = useState<string | null>('meera')
  const [waved, setWaved] = useState<ReadonlySet<string>>(new Set())
  const [joined, setJoined] = useState<ReadonlySet<string>>(new Set(['gym-buddies']))
  const [sheet, setSheet] = useState<Api['sheet']>(null)
  const [threads, setThreads] = useState<Thread[]>(THREADS)
  const [visible, setVisible] = useState(true)
  const [interests, setInterests] = useState<InterestId[]>(['running', 'gym'])
  const [name, setName] = useState('You')
  const [freeDays, setFreeDays] = useState<number[]>([0, 2, 4])
  const [slot, setSlot] = useState<'early' | 'midday' | 'evening'>('early')
  const [sky, setSky] = useState(loadSky)
  const setSkyHour = useCallback((hour: number | null) => setSky((v) => ({ ...v, hour })), [])
  const setSkyWeather = useCallback((weather: Weather) => setSky((v) => ({ ...v, weather })), [])
  useEffect(() => {
    try {
      localStorage.setItem(SKY_KEY, JSON.stringify(sky))
    } catch {
      /* private mode: the choice lasts until Connect closes */
    }
  }, [sky])
  const toggleDay = useCallback((d: number) => setFreeDays((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d].sort())), [])

  const toggleWave = useCallback((id: string, on?: boolean) => setWaved((s) => flip(s, id, on)), [])
  const toggleJoin = useCallback((id: string, on?: boolean) => setJoined((s) => flip(s, id, on)), [])
  const openSheet = useCallback((kind: 'person' | 'plan' | 'thread', id: string) => setSheet({ kind, id }), [])
  const closeSheet = useCallback(() => setSheet(null), [])
  const send = useCallback((threadId: string, text: string) => {
    const body = text.trim()
    if (!body) return
    const m: Message = { from: 'me', text: body, at: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }
    setThreads((all) => all.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, m] } : t)))
  }, [])
  const read = useCallback((threadId: string) => setThreads((all) => all.map((t) => (t.id === threadId && t.unread ? { ...t, unread: 0 } : t))), [])
  const toggleInterest = useCallback(
    (id: InterestId) => setInterests((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])),
    [],
  )

  const api = useMemo<Api>(
    () => ({
      tab, setTab, radius, setRadius, filter, setFilter, focus, setFocus, waved, toggleWave, joined, toggleJoin,
      sheet, openSheet, closeSheet, threads, send, read, visible, setVisible, interests, toggleInterest, name, setName, freeDays, toggleDay, slot, setSlot,
      skyHour: sky.hour, setSkyHour, skyWeather: sky.weather, setSkyWeather,
    }),
    [tab, radius, filter, focus, waved, toggleWave, joined, toggleJoin, sheet, openSheet, closeSheet, threads, send, read, visible, interests, toggleInterest, sky, setSkyHour, setSkyWeather, name, freeDays, toggleDay, slot],
  )
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
