/** The live walk store: where the steps come from, what is said when they cannot, and that everything is let go when it stops. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KCAL_PER_STEP, LiveWalk, POLL_MS, distanceM, kcalOf, speedKmh } from './liveWalk'
import type { Deps, PedometerApi } from './liveWalk'

function fakePedometer(over: Partial<{ stepCounting: boolean; permission: string; grantOnAsk: boolean }> = {}) {
  const o = { stepCounting: true, permission: 'granted', grantOnAsk: true, ...over }
  const state = { listener: null as null | ((e: { numberOfSteps?: number }) => void), started: false, asked: 0, removed: 0 }
  const api: PedometerApi = {
    isAvailable: async () => ({ stepCounting: o.stepCounting }),
    checkPermissions: async () => ({ activityRecognition: o.permission }),
    requestPermissions: async () => {
      state.asked++
      return { activityRecognition: o.grantOnAsk ? 'granted' : 'denied' }
    },
    startMeasurementUpdates: async () => void (state.started = true),
    stopMeasurementUpdates: async () => void (state.started = false),
    addListener: async (_e, cb) => {
      state.listener = cb
      return {
        remove: async () => {
          state.removed++
          state.listener = null
        },
      }
    },
  }
  return { api, state }
}

const deps = (over: Partial<Deps> = {}): Deps => ({ native: true, demo: false, now: () => Date.now(), pedometer: async () => fakePedometer().api, todaySteps: async () => 5000, baseToday: () => 4000, ...over })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-06T10:00:00'))
})
afterEach(() => vi.useRealTimers())

describe('steps from the phone', () => {
  it('starts the sensor, counts the steps as they come, and adds them to today', async () => {
    const p = fakePedometer()
    const w = new LiveWalk(deps({ pedometer: async () => p.api }))
    await w.start('phone')
    expect(w.getSnapshot()).toMatchObject({ phase: 'live', source: 'phone', steps: 0, today: 4000, walking: false })
    expect(p.state.started).toBe(true)

    p.state.listener?.({ numberOfSteps: 0 })
    vi.advanceTimersByTime(1000)
    p.state.listener?.({ numberOfSteps: 2 })
    vi.advanceTimersByTime(1000)
    p.state.listener?.({ numberOfSteps: 4 })
    expect(w.getSnapshot()).toMatchObject({ steps: 4, today: 4004, walking: true })
    expect(w.getSnapshot().cadence).toBeGreaterThan(60)
  })

  it('stands still when the steps stop, without a new step to say so', async () => {
    const p = fakePedometer()
    const w = new LiveWalk(deps({ pedometer: async () => p.api }))
    await w.start('phone')
    p.state.listener?.({ numberOfSteps: 0 })
    vi.advanceTimersByTime(1000)
    p.state.listener?.({ numberOfSteps: 3 })
    expect(w.getSnapshot().walking).toBe(true)
    vi.advanceTimersByTime(6000)
    expect(w.getSnapshot()).toMatchObject({ walking: false, cadence: 0, steps: 3 })
  })

  it('asks for the permission, and says what to do when it is refused', async () => {
    const p = fakePedometer({ permission: 'prompt', grantOnAsk: false })
    const w = new LiveWalk(deps({ pedometer: async () => p.api }))
    await w.start('phone')
    expect(p.state.asked).toBe(1)
    expect(w.getSnapshot().phase).toBe('blocked')
    expect(w.getSnapshot().note).toMatch(/Physical activity/)
    expect(p.state.started).toBe(false)
  })

  it('goes on when the permission is given at the prompt', async () => {
    const p = fakePedometer({ permission: 'prompt', grantOnAsk: true })
    const w = new LiveWalk(deps({ pedometer: async () => p.api }))
    await w.start('phone')
    expect(w.getSnapshot().phase).toBe('live')
  })

  it('says so when the phone has no step counter, or when this is not the Android app', async () => {
    const none = new LiveWalk(deps({ pedometer: async () => fakePedometer({ stepCounting: false }).api }))
    await none.start('phone')
    expect(none.getSnapshot()).toMatchObject({ phase: 'unavailable' })
    expect(none.getSnapshot().note).toMatch(/no step counter/)
    const web = new LiveWalk(deps({ native: false }))
    await web.start('phone')
    expect(web.getSnapshot()).toMatchObject({ phase: 'unavailable' })
    expect(web.getSnapshot().note).toMatch(/Android app/)
  })

  it('reports a sensor that fails to start', async () => {
    const w = new LiveWalk(deps({ pedometer: async () => { throw new Error('plugin missing') } }))
    await w.start('phone')
    expect(w.getSnapshot()).toMatchObject({ phase: 'error', note: 'plugin missing' })
  })

  it('lets go of the sensor when it stops, and keeps the count on screen', async () => {
    const p = fakePedometer()
    const w = new LiveWalk(deps({ pedometer: async () => p.api }))
    await w.start('phone')
    p.state.listener?.({ numberOfSteps: 0 })
    vi.advanceTimersByTime(1000)
    p.state.listener?.({ numberOfSteps: 9 })
    await w.stop()
    expect(p.state.started).toBe(false)
    expect(p.state.removed).toBe(1)
    expect(w.getSnapshot()).toMatchObject({ phase: 'idle', steps: 9, walking: false })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not count a sensor that answers after the walk was stopped', async () => {
    const p = fakePedometer()
    const w = new LiveWalk(deps({ pedometer: async () => p.api }))
    await w.start('phone')
    const late = p.state.listener
    await w.stop()
    late?.({ numberOfSteps: 50 })
    expect(w.getSnapshot().steps).toBe(0)
  })
})

describe('steps from a watch or band', () => {
  it('reads today from Health Connect every 15 seconds and counts what comes after the first reading', async () => {
    let total = 5000
    const w = new LiveWalk(deps({ todaySteps: async () => total }))
    await w.start('health')
    expect(w.getSnapshot()).toMatchObject({ phase: 'live', source: 'health', steps: 0, today: 5000 })
    expect(w.getSnapshot().note).toMatch(/Health Connect/)

    total = 5030
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(w.getSnapshot()).toMatchObject({ steps: 30, today: 5030 })

    total = 5062
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(w.getSnapshot()).toMatchObject({ steps: 62, today: 5062, walking: true })
    expect(w.getSnapshot().cadence).toBeGreaterThan(60)
  })

  it('keeps going after a failed read', async () => {
    let fail = false
    let total = 100
    const w = new LiveWalk(deps({ todaySteps: async () => { if (fail) throw new Error('offline'); return total } }))
    await w.start('health')
    fail = true
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(w.getSnapshot().phase).toBe('live')
    fail = false
    total = 140
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(w.getSnapshot().steps).toBe(40)
  })

  it('stops polling when the walk stops', async () => {
    const w = new LiveWalk(deps())
    await w.start('health')
    await w.stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('starting again and the demo', () => {
  it('ends the walk that was on when another starts, and starts the count again', async () => {
    const p = fakePedometer()
    const w = new LiveWalk(deps({ pedometer: async () => p.api }))
    await w.start('phone')
    p.state.listener?.({ numberOfSteps: 0 })
    vi.advanceTimersByTime(1000)
    p.state.listener?.({ numberOfSteps: 20 })
    await w.start('health')
    expect(p.state.removed).toBe(1)
    expect(w.getSnapshot()).toMatchObject({ source: 'health', steps: 0 })
  })

  it('makes up steps in the demo, in walks and rests', async () => {
    const w = new LiveWalk(deps({ demo: true, native: false }))
    await w.start('phone')
    expect(w.getSnapshot()).toMatchObject({ phase: 'live', simulated: true })
    vi.advanceTimersByTime(10_000)
    expect(w.getSnapshot().steps).toBeGreaterThan(10)
    expect(w.getSnapshot().walking).toBe(true)
    await w.stop()
  })
})

describe('what the steps mean', () => {
  it('estimates distance, speed and calories from the steps', () => {
    expect(distanceM(1000)).toBe(750)
    expect(speedKmh(100)).toBeCloseTo(4.5, 5)
    expect(KCAL_PER_STEP).toBe(0.05)
    expect(kcalOf(10_000)).toBe(500)
  })
})
