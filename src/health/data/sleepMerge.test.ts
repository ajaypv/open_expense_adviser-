import { describe, expect, it } from 'vitest'
import { mergeNights } from './sleepMerge'
import type { SleepSession } from './types'

const t = (h: number, m = 0) => new Date(2026, 11, 28, h, m).toISOString()
const session = (start: string, end: string, asleep: number, extra: Partial<SleepSession> = {}): SleepSession => ({ start, end, totalMinutes: asleep, asleepMinutes: asleep, stages: { light: asleep }, source: 'shealth', ...extra })

describe('mergeNights', () => {
  it('makes one night of a sleep broken by an hour awake', () => {
    const night = mergeNights([session(t(23, 24), new Date(2026, 11, 29, 4, 4).toISOString(), 244), session(new Date(2026, 11, 29, 5, 4).toISOString(), new Date(2026, 11, 29, 6, 0).toISOString(), 49)])
    expect(night).toHaveLength(1)
    expect(night[0].asleepMinutes).toBe(293)
    expect(night[0].stages).toEqual({ light: 293, awake: 60 })
    expect(night[0].start).toBe(t(23, 24))
  })
  it('draws the time awake between the pieces, and never counts it as sleep', () => {
    const a = session(t(23), new Date(2026, 11, 29, 3).toISOString(), 240, { segments: [{ stage: 'light', start: +new Date(t(23)), end: +new Date(2026, 11, 29, 3) }] })
    const b = session(new Date(2026, 11, 29, 4).toISOString(), new Date(2026, 11, 29, 7).toISOString(), 180, { segments: [{ stage: 'deep', start: +new Date(2026, 11, 29, 4), end: +new Date(2026, 11, 29, 7) }] })
    const [n] = mergeNights([b, a])
    expect(n.segments?.map((x) => x.stage)).toEqual(['light', 'awake', 'deep'])
    expect(n.asleepMinutes).toBe(420)
  })
  it('keeps a nap, a sleep far apart, and overlapping recordings as they were', () => {
    expect(mergeNights([session(t(23), new Date(2026, 11, 29, 6).toISOString(), 420), session(new Date(2026, 11, 29, 14).toISOString(), new Date(2026, 11, 29, 15).toISOString(), 60)])).toHaveLength(2)
    expect(mergeNights([session(t(23), new Date(2026, 11, 29, 6).toISOString(), 420), session(t(23, 10), new Date(2026, 11, 29, 6).toISOString(), 410, { source: 'phone' })])).toHaveLength(2)
  })
})
