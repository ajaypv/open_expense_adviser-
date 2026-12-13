import { WebPlugin } from '@capacitor/core'
import { DAY } from '../../core/util'
import type { JournalEntry, JournalPlugin, PageOptions } from './types'
import { newestFirst } from './types'

export function demoEntries(now = Date.now()): JournalEntry[] {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Array.from({ length: 36 }, (_, i): JournalEntry => {
    const day = today.getTime() - Math.floor(i / 3) * DAY
    const kind = (['activity', 'sleep', 'weight'] as const)[i % 3]
    const end = day + (kind === 'activity' ? 8 : kind === 'sleep' ? 7 : 6) * 3_600_000
    const start = end - (kind === 'sleep' ? 8 * 3_600_000 : kind === 'activity' ? 30 * 60_000 : 0)
    return {
      id: `demo:${i}`, kind, start, end, source: 'Demo watch', sources: ['Demo watch'], origin: 'health_connect',
      ...(kind === 'activity' ? { activityType: 'walking', steps: 3200, distanceM: 2400, kcal: 145, avgHr: 102 } : {}),
      ...(i === 0 ? { routePreview: [
        { tMs: start, lat: 12.9763, lng: 77.5929 },
        { tMs: start + 5 * 60_000, lat: 12.9775, lng: 77.5943 },
        { tMs: start + 10 * 60_000, lat: 12.9793, lng: 77.5945 },
        { tMs: start + 15 * 60_000, lat: 12.9804, lng: 77.5925 },
        { tMs: start + 20 * 60_000, lat: 12.9788, lng: 77.5908 },
        { tMs: start + 25 * 60_000, lat: 12.9772, lng: 77.5910 },
        { tMs: end, lat: 12.9764, lng: 77.5926 },
      ] } : {}),
      ...(kind === 'weight' ? { value: 73 + Math.floor(i / 3) * 0.1 } : {}),
      ...(kind === 'sleep' ? { value: 450, avgHr: 58 } : {}),
      segments: kind === 'sleep' ? [
        { stage: 'light', start, end: start + 3 * 3_600_000 },
        { stage: 'deep', start: start + 3 * 3_600_000, end: start + 5 * 3_600_000 },
        { stage: 'rem', start: start + 5 * 3_600_000, end: end - 30 * 60_000 },
        { stage: 'awake', start: end - 30 * 60_000, end },
      ] : [],
    }
  }).sort(newestFirst)
}

export class JournalWeb extends WebPlugin implements JournalPlugin {
  private readonly entries: JournalEntry[]
  private readonly demo: boolean
  constructor(demo = false, empty = false) {
    super()
    this.demo = demo
    this.entries = demo && !empty ? demoEntries() : []
  }
  async status() {
    return {
      available: this.demo,
      granted: this.demo ? ['exercise', 'steps', 'sleep', 'weight'] : [],
      background: false,
      history: false,
      routeRead: false,
      routeWrite: false,
    }
  }
  async getEntries({ offset, limit, kinds, afterId }: PageOptions) {
    if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new Error('Invalid Journal page.')
    }
    const entries = this.entries.filter((entry) => !kinds || kinds.includes(entry.kind))
    const anchor = afterId ? entries.findIndex((entry) => entry.id === afterId) : -1
    if (afterId && anchor < 0) throw new Error('This page changed. Refresh Journal to continue.')
    const from = afterId ? anchor + 1 : offset
    return { entries: entries.slice(from, from + limit), hasMore: from + limit < entries.length, total: entries.length }
  }
  async refresh() {
    if (!this.demo) throw new Error('Journal sync needs Health Connect on Android.')
    return { added: 0, updated: 0, removed: 0 }
  }
  async requestHealthPermissions() {
    if (!this.demo) throw new Error('Health Connect permissions are available in the Android app.')
    return { granted: (await this.status()).granted }
  }
  async startWalk(_options: { activity: 'walking' | 'running' | 'biking' }): Promise<{ started: boolean }> {
    throw new Error('Walk recording is available in the Android app.')
  }
  async stopWalk() {
    return { stopping: false }
  }
  async walkStatus() {
    return { active: false }
  }
  async automaticActivityStatus() {
    return { enabled: false }
  }
  async setAutomaticActivityDetection(_options: { enabled: boolean }): Promise<{ enabled: boolean }> {
    throw new Error('Automatic activity detection is available in the Android app.')
  }
  async getRoute({ id }: { id: string }) {
    const points = this.entries.find((entry) => entry.id === id)?.routePreview ?? []
    return { points, available: points.length > 1 }
  }
  async applyCorrection(_options: { id: string; activity?: string; hidden?: boolean; dismiss?: boolean }): Promise<{ saved: boolean }> {
    throw new Error('Journal corrections are available in the Android app.')
  }
  async deleteRoute(_options: { id: string }): Promise<{ deleted: boolean }> {
    throw new Error('Route management is available in the Android app.')
  }
  async deleteEntry(_options: { id: string }): Promise<{ deleted: boolean }> {
    throw new Error('Journal entry management is available in the Android app.')
  }
}
