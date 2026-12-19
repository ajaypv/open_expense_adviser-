/** Turning a running step total into "walking now?" and steps a minute. */
import { describe, expect, it } from 'vitest'
import { StepTracker } from './stepTracker'

/** A person walking at `spm` steps a minute: the total as a sensor would report it, in bursts every second, from `from` to `to` (ms). */
function walk(t: StepTracker, spm: number, from: number, to: number, start = 0) {
  for (let at = from; at <= to; at += 1000) t.push(start + Math.round(((at - from) / 60_000) * spm), at)
}

describe('walking and pace', () => {
  it('is standing still before any step', () => {
    const t = new StepTracker()
    t.push(0, 1000)
    expect(t.pace(2000)).toMatchObject({ steps: 0, walking: false, cadence: 0 })
  })

  it('works out steps a minute from the steps of the last few seconds', () => {
    const t = new StepTracker()
    walk(t, 120, 0, 12_000)
    const p = t.pace(12_000)
    expect(p.walking).toBe(true)
    expect(p.steps).toBe(24)
    expect(p.cadence).toBeGreaterThanOrEqual(115)
    expect(p.cadence).toBeLessThanOrEqual(125)
  })

  it('follows a change of pace', () => {
    const t = new StepTracker()
    walk(t, 90, 0, 20_000)
    const slow = t.pace(20_000).cadence
    walk(t, 150, 21_000, 40_000, t.pace(20_000).steps)
    const fast = t.pace(40_000).cadence
    expect(slow).toBeGreaterThan(80)
    expect(slow).toBeLessThan(100)
    expect(fast).toBeGreaterThan(135)
    expect(fast).toBeLessThan(160)
  })

  it('stands still once no steps have come for a few seconds, and keeps the count', () => {
    const t = new StepTracker()
    walk(t, 110, 0, 10_000)
    expect(t.pace(11_000).walking).toBe(true)
    const later = t.pace(15_000)
    expect(later).toMatchObject({ walking: false, cadence: 0 })
    expect(later.steps).toBe(18)
  })

  it('starts walking again when steps come again', () => {
    const t = new StepTracker()
    walk(t, 110, 0, 5000)
    t.push(t.pace(5000).steps, 20_000) // still, nothing new
    expect(t.pace(20_000).walking).toBe(false)
    walk(t, 110, 21_000, 30_000, t.pace(20_000).steps)
    expect(t.pace(30_000).walking).toBe(true)
  })
})

describe('what is not walking', () => {
  it('does not take steps from a long gap (the app was out of sight) as a sprint', () => {
    const t = new StepTracker()
    walk(t, 100, 0, 6000)
    t.push(t.pace(6000).steps + 400, 6000 + 120_000) // 400 steps arrive together after two minutes
    const p = t.pace(126_000)
    expect(p.steps).toBe(410)
    expect(p.cadence).toBe(0)
    expect(p.walking).toBe(false)
  })

  it('never reports an impossible pace', () => {
    const t = new StepTracker()
    for (let i = 0; i < 6; i++) t.push((i + 1) * 15, i * 1000) // 15 steps a second
    expect(t.pace(5000).cadence).toBeLessThanOrEqual(220)
  })

  it('begins again when the counter starts from zero', () => {
    const t = new StepTracker()
    walk(t, 100, 0, 8000)
    t.push(0, 9000)
    expect(t.pace(9000).steps).toBe(0)
    t.push(3, 10_000)
    expect(t.pace(10_000)).toMatchObject({ steps: 3, walking: true })
  })

  it('can wait longer between steps, for a watch that syncs now and then', () => {
    const t = new StepTracker({ quietMs: 32_000, windowMs: 45_000, gapMs: 60_000 })
    t.push(0, 0)
    t.push(30, 15_000)
    t.push(58, 30_000)
    const p = t.pace(35_000)
    expect(p.walking).toBe(true)
    expect(p.cadence).toBeGreaterThan(90)
    expect(t.pace(70_000).walking).toBe(false)
  })
})
