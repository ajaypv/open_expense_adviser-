import type { PluginListenerHandle } from '@capacitor/core'

export type JournalKind = 'activity' | 'sleep' | 'weight'
export interface JournalRoutePoint {
  tMs: number
  lat: number
  lng: number
  accM?: number | null
  speedMps?: number | null
}
export interface JournalEntry {
  id: string
  kind: JournalKind
  start: number
  end: number
  source: string
  sources: string[]
  origin: 'health_connect' | 'recorded' | 'manual' | 'automatic'
  activityType?: string
  steps?: number
  distanceM?: number
  kcal?: number
  avgHr?: number
  value?: number
  inferred?: boolean
  flags?: number
  consistency?: string | null
  routePreview?: JournalRoutePoint[]
  segments: { stage: string; start: number; end: number }[]
}
export const newestFirst = (a: JournalEntry, b: JournalEntry) => b.end - a.end || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
export interface JournalStatus {
  available: boolean
  granted: string[]
  background: boolean
  history: boolean
  routeRead?: boolean
  routeWrite?: boolean
}
export interface JournalPage {
  entries: JournalEntry[]
  hasMore: boolean
  total: number
}
export interface JournalChange { updated: JournalEntry[]; removedIds: string[] }
export interface PageOptions {
  offset: number
  limit: number
  kinds?: JournalKind[]
  /** Anchor older pages while new entries shift the offset. */
  afterId?: string
}
export interface LiveWalk {
  active: boolean
  entryId?: string
  activity?: string
  startedAt?: number
  steps?: number
  distanceM?: number
  points?: JournalRoutePoint[]
}
export interface WalkEvent {
  event: 'walkTick' | 'walkStopped' | 'walkError'
  entryId?: string
  activity?: string
  steps?: number
  distanceM?: number
  durationMs?: number
  startedAt?: number
  tMs?: number
  lat?: number
  lng?: number
  message?: string
}
export interface JournalPlugin {
  status(): Promise<JournalStatus>
  getEntries(options: PageOptions): Promise<JournalPage>
  refresh(options: { scope: 'recent' } | { scope: 'range'; start: number; end: number }): Promise<{ added: number; updated: number; removed: number }>
  requestHealthPermissions(options: { permissions: ('writeExercise' | 'writeRoute' | 'background' | 'history')[] }): Promise<{
    granted: string[]
    canWriteExercise?: boolean
    canWriteRoute?: boolean
  }>
  startWalk(options: { activity: 'walking' | 'running' | 'biking' }): Promise<{ started: boolean }>
  stopWalk(): Promise<{ stopping: boolean }>
  walkStatus(): Promise<LiveWalk>
  automaticActivityStatus(): Promise<{ enabled: boolean }>
  setAutomaticActivityDetection(options: { enabled: boolean }): Promise<{ enabled: boolean }>
  getRoute(options: { id: string }): Promise<{ points: JournalRoutePoint[]; available: boolean }>
  applyCorrection(options: { id: string; activity?: string; hidden?: boolean; dismiss?: boolean }): Promise<{ saved: boolean }>
  deleteRoute(options: { id: string }): Promise<{ deleted: boolean }>
  deleteEntry(options: { id: string }): Promise<{ deleted: boolean }>
  addListener(event: 'journalChanged', listener: (change: JournalChange) => void): Promise<PluginListenerHandle>
  addListener(event: 'walkEvent', listener: (event: WalkEvent) => void): Promise<PluginListenerHandle>
}
