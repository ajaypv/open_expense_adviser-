import { describe, expect, it, vi } from 'vitest'
import { journalActivityExport } from './journalExport'
import type { JournalEntry } from './types'

const now = new Date(2026, 0, 10, 12).getTime()
const activity = (id: string, start: number, duration: number, over: Partial<JournalEntry> = {}): JournalEntry => ({
  id,
  kind: 'activity',
  start,
  end: start + duration,
  source: 'Private source',
  sources: ['Private source'],
  origin: 'recorded',
  steps: 1000,
  distanceM: 1500,
  routePreview: [{ tMs: start, lat: 51.5, lng: -0.12 }],
  segments: [],
  ...over,
})

describe('journalActivityExport', () => {
  it('paginates and returns only aggregate totals for activities in the selected range', async () => {
    const first = activity('private-entry-id', new Date(2026, 0, 10, 8).getTime(), 30 * 60_000)
    const old = activity('old-entry-id', new Date(2026, 0, 8, 8).getTime(), 20 * 60_000)
    const second = activity('another-entry-id', new Date(2026, 0, 9, 18).getTime(), 15 * 60_000, {
      steps: undefined,
      distanceM: undefined,
    })
    const getEntries = vi.fn()
      .mockResolvedValueOnce({ entries: [first, second], hasMore: true, total: 3 })
      .mockResolvedValueOnce({ entries: [old], hasMore: false, total: 3 })

    const result = await journalActivityExport(2, now, { getEntries })

    expect(getEntries).toHaveBeenNthCalledWith(1, { offset: 0, limit: 100, kinds: ['activity'] })
    expect(getEntries).toHaveBeenNthCalledWith(2, { offset: 2, limit: 100, kinds: ['activity'], afterId: 'another-entry-id' })
    expect(result).toMatchObject({ entries: 2, durationMinutes: 45, steps: 1000, distanceM: 1500, rangeDays: 2 })
    expect(JSON.stringify(result)).not.toMatch(/private-entry-id|Private source|51\.5|-0\.12|routePreview/)
  })

  it('returns no Journal export when there are no activities in range', async () => {
    const getEntries = vi.fn().mockResolvedValue({ entries: [], hasMore: false, total: 0 })
    await expect(journalActivityExport(1, now, { getEntries })).resolves.toBeUndefined()
  })
})
