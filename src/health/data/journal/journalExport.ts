import { DAY, startOfDay } from '../../core/util'
import { Journal } from './plugin'
import type { JournalEntry, JournalPlugin } from './types'
import type { JournalActivityExport } from '../types'

const PAGE_SIZE = 100

export async function journalActivityExport(
  rangeDays: number,
  nowMs = Date.now(),
  journal: Pick<JournalPlugin, 'getEntries'> = Journal,
): Promise<JournalActivityExport | undefined> {
  const rangeStart = startOfDay(new Date(nowMs - (rangeDays - 1) * DAY)).getTime()
  let offset = 0
  let afterId: string | undefined
  let entries = 0
  let durationMs = 0
  let steps = 0
  let stepEntries = 0
  let distanceM = 0
  let distanceEntries = 0

  while (true) {
    const page = await journal.getEntries({
      offset,
      limit: PAGE_SIZE,
      kinds: ['activity'],
      ...(afterId ? { afterId } : {}),
    })
    for (const entry of page.entries) {
      if (!inRange(entry, rangeStart, nowMs)) continue
      entries++
      durationMs += Math.max(0, entry.end - entry.start)
      if (typeof entry.steps === 'number' && Number.isFinite(entry.steps)) {
        steps += entry.steps
        stepEntries++
      }
      if (typeof entry.distanceM === 'number' && Number.isFinite(entry.distanceM)) {
        distanceM += entry.distanceM
        distanceEntries++
      }
    }
    if (!page.hasMore) break
    const last = page.entries.at(-1)
    if (!last) throw new Error('Journal returned an empty page while more entries were expected.')
    afterId = last.id
    offset += page.entries.length
  }

  if (!entries) return undefined
  return {
    note: 'Aggregate Journal activity totals only. Route points, maps, entry IDs and source names are not included.',
    rangeDays,
    entries,
    durationMinutes: Math.round(durationMs / 60_000),
    ...(stepEntries ? { steps } : {}),
    ...(distanceEntries ? { distanceM: Math.round(distanceM) } : {}),
  }
}

function inRange(entry: JournalEntry, start: number, end: number) {
  return entry.start >= start && entry.start <= end
}
