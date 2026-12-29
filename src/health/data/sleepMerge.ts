import type { SleepSession } from './types'

/** Waking in the night splits one night into several sessions; stretches up to this far apart are one night. */
export const NIGHT_GAP_MS = 2 * 3_600_000
/** A night is never longer than this, so a nap that follows a short morning is not pulled into it. */
export const MAX_NIGHT_MS = 14 * 3_600_000

const at = (iso: string) => Date.parse(iso)

/**
 * Puts the pieces of one night together: sessions that start up to two hours after the one before ends are one night (the person woke in the middle
 * and went back to sleep). The time awake in between is added as an "awake" stretch, so it is drawn but never counted as sleep; the minutes asleep and
 * the minutes in each stage are summed. Sessions that overlap (a phone and a watch recording the same sleep) are left as they were.
 */
export function mergeNights(sessions: SleepSession[]): SleepSession[] {
  const sorted = [...sessions].sort((a, b) => at(a.start) - at(b.start))
  const out: SleepSession[] = []
  for (const s of sorted) {
    const prev = out[out.length - 1]
    const gap = prev ? at(s.start) - at(prev.end) : -1
    if (prev && gap >= 0 && gap <= NIGHT_GAP_MS && at(s.end) - at(prev.start) <= MAX_NIGHT_MS) {
      const stages = { ...prev.stages }
      for (const [k, v] of Object.entries(s.stages)) stages[k] = (stages[k] ?? 0) + v
      const awakeMin = Math.round(gap / 60_000)
      if (awakeMin > 0) stages.awake = (stages.awake ?? 0) + awakeMin
      const segments = prev.segments || s.segments
        ? [...(prev.segments ?? []), ...(gap > 0 ? [{ stage: 'awake', start: at(prev.end), end: at(s.start) }] : []), ...(s.segments ?? [])]
        : undefined
      out[out.length - 1] = {
        start: prev.start,
        end: s.end,
        totalMinutes: prev.totalMinutes + s.totalMinutes + awakeMin,
        asleepMinutes: prev.asleepMinutes + s.asleepMinutes,
        stages,
        ...(segments ? { segments } : {}),
        source: prev.source ?? s.source,
      }
    } else out.push(s)
  }
  return out
}
