/**
 * What the Health screens share with each other: which screen is open, and which sheet (if any). A screen opens a sheet with
 * `openSheet('food')` and does not need to know where the sheet is drawn; the shell draws it (see `sheets/index.tsx`).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { haptics } from '../core/haptics'
import { app, type TabId } from '../core/store'
import { HEALTH_TABS, recall, remember } from '../../ui/tabMemory'
import { postCoachRequest } from '../data/coachRequest'

/** Every sheet and full page the Health side can open. Each has its own file in `sheets/`. */
export type SheetId = 'add' | 'chat' | 'copy' | 'food' | 'meal' | 'records' | 'places' | 'body' | 'breathing' | 'info' | 'water' | 'goals' | 'walk' | 'scan' | 'weight' | 'quotes' | 'fitness'
/** What a sheet is told when it is opened, such as the meal to edit. Each sheet reads what it needs. */
export type SheetProps = Record<string, unknown>

interface HealthUiApi {
  tab: TabId
  setTab: (id: TabId) => void
  sheet: { id: SheetId; props: SheetProps } | null
  openSheet: (id: SheetId, props?: SheetProps) => void
  closeSheet: () => void
}

const Ctx = createContext<HealthUiApi | null>(null)

export function useHealthUi(): HealthUiApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('useHealthUi is used outside HealthUiProvider')
  return v
}

/**
 * `chatInCoachTab`: in the app, anything that opens the chat goes to the Coach page instead (the camera, a report or a question is handed to it as a
 * request, see coachRequest.ts), so there is one place to talk to the coach. Without it (the tests of the sheets) the chat opens as a sheet.
 */
export function HealthUiProvider({ children, chatInCoachTab = false }: { children: ReactNode; chatInCoachTab?: boolean }) {
  // The page is kept across a refresh or a fresh start (see tabMemory.ts).
  const [tab, setTabState] = useState<TabId>(() => {
    const t = recall('app.tab.health', HEALTH_TABS, 'today')
    app.tab = t
    return t
  })
  const [sheet, setSheet] = useState<HealthUiApi['sheet']>(null)
  const setTab = useCallback((id: TabId) => {
    haptics.select()
    app.tab = id
    remember('app.tab.health', id)
    setTabState(id)
  }, [])
  const openSheet = useCallback(
    (id: SheetId, props: SheetProps = {}) => {
      if (id === 'chat' && chatInCoachTab) {
        postCoachRequest(props)
        setSheet(null)
        setTab('ai')
        return
      }
      setSheet({ id, props })
    },
    [chatInCoachTab, setTab],
  )
  const closeSheet = useCallback(() => setSheet(null), [])
  const api = useMemo(() => ({ tab, setTab, sheet, openSheet, closeSheet }), [tab, setTab, sheet, openSheet, closeSheet])
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
