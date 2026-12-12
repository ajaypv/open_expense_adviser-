import { createContext, startTransition, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEMO } from '../health/core/util'

/**
 * The app does three jobs: Money (the expense tracker), Health (Health Connect, sleep, heart, food) and Connect (finding people nearby to walk,
 * run, practise yoga or go to the gym with). One is shown at a time, in this order, which is also the order of the switch at the top.
 */
export type AppMode = 'money' | 'health' | 'connect'
export const MODES: AppMode[] = ['money', 'health', 'connect']

const KEY = 'app.mode'

function saved(): AppMode {
  // `?demo` (development only) is for previewing Health with its made-up data, so it opens there.
  if (DEMO) return 'health'
  try {
    const v = localStorage.getItem(KEY)
    return v === 'health' || v === 'connect' ? v : 'money'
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
    if (next === from) return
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
  const toggle = useCallback(() => setMode(mode === 'money' ? 'health' : 'money'), [mode, setMode])
  const api = useMemo(() => ({ mode, setMode, toggle }), [mode, setMode, toggle])
  return <ModeContext.Provider value={api}>{children}</ModeContext.Provider>
}
