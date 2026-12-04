import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { DEMO } from '../health/core/util'

/** The app does two jobs: Money (the expense tracker) and Health (Health Connect, sleep, heart, food). One is shown at a time. */
export type AppMode = 'money' | 'health'

const KEY = 'app.mode'

function saved(): AppMode {
  // `?demo` (development only) is for previewing Health with its made-up data, so it opens there.
  if (DEMO) return 'health'
  try {
    return localStorage.getItem(KEY) === 'health' ? 'health' : 'money'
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
  const setMode = useCallback((next: AppMode) => {
    setModeState(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* storage blocked: the choice lasts until the app is closed */
    }
  }, [])
  const toggle = useCallback(() => setMode(mode === 'money' ? 'health' : 'money'), [mode, setMode])
  const api = useMemo(() => ({ mode, setMode, toggle }), [mode, setMode, toggle])
  return <ModeContext.Provider value={api}>{children}</ModeContext.Provider>
}
