import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { DEMO } from '../health/core/util'
import { FINANCE_DEMO } from '../data/financeDemo'

/**
 * The app does five jobs: Money (the expense tracker), Health (Health Connect, sleep, heart, food), Connect (finding people nearby to walk,
 * run, practise yoga or go to the gym with), Walk (live illustrated neighborhood map, friends, leaderboard, chats & badges) and Style
 * (the swipe-to-dress outfit mixer). One is shown at a time, in this order, which is also the order of the switch at the top.
 */
export type AppMode = 'money' | 'health' | 'connect' | 'walk' | 'dress'
export const MODES: AppMode[] = ['money', 'health', 'connect', 'walk', 'dress']

const KEY = 'app.mode'
const PARTS_KEY = 'app.parts'

/**
 * Which of the three the person uses. Money is always on (it is the app's base); Health and Connect can be turned off, at the start or in Settings,
 * and then drop out of the switch, the swipe along the bottom bar and the gesture. Everyone who had the app before has all three.
 */
let parts: AppMode[] = readParts()
const listeners = new Set<() => void>()

function readParts(): AppMode[] {
  try {
    const raw = localStorage.getItem(PARTS_KEY)
    if (!raw) return MODES
    const list = JSON.parse(raw) as string[]
    return MODES.filter((m) => m === 'money' || list.includes(m))
  } catch {
    return MODES
  }
}
export const enabledModes = (): AppMode[] => parts

export function setModeEnabled(mode: AppMode, on: boolean) {
  if (mode === 'money') return
  const next = MODES.filter((m) => m === 'money' || (m === mode ? on : parts.includes(m)))
  parts = next
  try {
    localStorage.setItem(PARTS_KEY, JSON.stringify(next))
  } catch {
    /* storage blocked: the choice lasts until the app is closed */
  }
  listeners.forEach((l) => l())
}

export function useEnabledModes(): AppMode[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => parts,
    () => parts,
  )
}

function saved(): AppMode {
  // `?financedemo` (development only) opens Finance with sample data.
  if (FINANCE_DEMO) return 'money'
  // `?demo` (development only) is for previewing Health with its made-up data, so it opens there.
  if (DEMO) return 'health'
  try {
    const v = localStorage.getItem(KEY)
    return v === 'health' || v === 'connect' || v === 'walk' || v === 'dress' ? v : 'money'
  } catch {
    return 'money'
  }
}

interface ModeApi {
  mode: AppMode
  setMode: (mode: AppMode) => void
  /** Switches to the other one. */
  toggle: () => void
}

const ModeContext = createContext<ModeApi>({ mode: 'money', setMode: () => {}, toggle: () => {} })

export const useAppMode = () => useContext(ModeContext)

export function AppModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<AppMode>(saved)
  const modeRef = useRef(mode)
  const setMode = useCallback((next: AppMode) => {
    const from = modeRef.current
    if (next === from || !parts.includes(next)) return
    modeRef.current = next
    // The new side fades and slides in a little, in the direction of the switch (Money, Health, Connect, or back). That is a short animation of the new
    // screen alone: a page-wide view transition, which photographs the old and the new screen whole, made a switch take about three times as long.
    // The change is a low-priority update, so the tap answers at once and the old screen stays usable until the new one is ready.
    const root = document.documentElement
    root.dataset.modeDir = MODES.indexOf(next) > MODES.indexOf(from) ? 'forward' : 'backward'
    window.setTimeout(() => delete root.dataset.modeDir, 400)
    startTransition(() => setModeState(next))
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* storage blocked: the choice lasts until the app is closed */
    }
  }, [])
  // The movement that switches goes between Money and Health; from Connect it goes to Money.
  // Turning off the side that is open sends the person back to Money.
  const on = useEnabledModes()
  useEffect(() => {
    if (!on.includes(modeRef.current)) setMode('money')
  }, [on, setMode])
  const toggle = useCallback(() => setMode(mode === 'money' ? 'health' : 'money'), [mode, setMode])
  const api = useMemo(() => ({ mode, setMode, toggle }), [mode, setMode, toggle])
  return <ModeContext.Provider value={api}>{children}</ModeContext.Provider>
}
