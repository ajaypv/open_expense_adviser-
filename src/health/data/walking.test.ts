import { describe, expect, it } from 'vitest'
import { dayKey } from '../core/util'
import type { AppData } from './health'
import type { MetricResult } from './types'
import { appName, applyTodayWalking, bestSource, type Walking } from './walking'

const rec = (sourceName: string | undefined, value: number) => ({ sourceName, value })

describe('bestSource', () => {
  it('takes the app that counted most when it beats the combined total', () => {
    const r = bestSource([rec('com.google.android.apps.fitness', 3000), rec('com.sec.android.app.shealth', 2500), rec('com.sec.android.app.shealth', 2500)], 4200)
    expect(r).toEqual({ source: 'Samsung Health', value: 5000, combined: 4200 })
  })

  it('never adds two apps together, and never lowers the total', () => {
    expect(bestSource([rec('a.b.one', 3000), rec('a.b.two', 3000)], 4000)).toBeNull()
    expect(bestSource([rec('a.b.one', 4000)], 4000)).toBeNull()
    expect(bestSource([], 100)).toBeNull()
  })

  it('ignores records that are not a number or not positive', () => {
    expect(bestSource([rec('a.b.one', Number.NaN), rec('a.b.one', -5), rec(undefined, 900)], 500)).toEqual({ source: 'Unknown', value: 900, combined: 500 })
  })
})

describe('appName', () => {
  it('names the usual apps and falls back to the last part of the package', () => {
    expect(appName('com.sec.android.app.shealth')).toBe('Samsung Health')
    expect(appName('com.example.stepcounter')).toBe('Stepcounter')
  })
})

describe('applyTodayWalking', () => {
  const now = new Date(2026, 11, 6, 16, 30)
  const metric = (id: string, today: number): MetricResult => ({ id, label: id, group: 'Activity', kind: 'sum', count: 1, daily: [{ date: dayKey(now), value: today }], today }) as MetricResult
  const dataOf = (steps: number, distance: number) => {
    const results = [metric('steps', steps), metric('distance', distance)]
    return { now, results, byId: new Map(results.map((r) => [r.id, r])) } as unknown as AppData
  }
  const walking = (steps: number, meters: number): Walking => ({ days: [{ date: now, steps, meters }], hourly: [], loadedAt: 0 }) as unknown as Walking

  it('raises today to the walking page figure, in the total and in the day list', () => {
    const d = dataOf(3500, 2600)
    applyTodayWalking(d, walking(5100, 3900))
    expect(d.byId.get('steps')?.today).toBe(5100)
    expect(d.byId.get('steps')?.daily?.[0].value).toBe(5100)
    expect(d.byId.get('distance')?.today).toBe(3900)
  })

  it('never lowers a figure, and does nothing without walking data', () => {
    const d = dataOf(6000, 4500)
    applyTodayWalking(d, walking(5100, 3900))
    expect(d.byId.get('steps')?.today).toBe(6000)
    applyTodayWalking(d, null)
    expect(d.byId.get('distance')?.today).toBe(4500)
  })
})
