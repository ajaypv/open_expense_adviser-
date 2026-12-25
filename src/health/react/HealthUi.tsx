/**
 * What the Health screens share with each other: which screen is open, and which sheet (if any). A screen opens a sheet with
 * `openSheet('food')` and does not need to know where the sheet is drawn; the shell draws it (see `sheets/index.tsx`).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { haptics } from '../core/haptics'
import { app, type TabId } from '../core/store'
import { HEALTH_TABS, recall, remember } from '../../ui/tabMemory'

/** Every sheet and full page the Health side can open. Each has its own file in `sheets/`. */
export type SheetId = 'add' | 'chat' | 'copy' | 'food' | 'meal' | 'records' | 'places' | 'body' | 'breathing' | 'info' | 'water' | 'goals' | 'walk' | 'scan' | 'weight' | 'quotes'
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

export function HealthUiProvider({ children }: { children: ReactNode }) {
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
  const openSheet = useCallback((id: SheetId, props: SheetProps = {}) => setSheet({ id, props }), [])
  const closeSheet = useCallback(() => setSheet(null), [])
  const api = useMemo(() => ({ tab, setTab, sheet, openSheet, closeSheet }), [tab, setTab, sheet, openSheet, closeSheet])
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
