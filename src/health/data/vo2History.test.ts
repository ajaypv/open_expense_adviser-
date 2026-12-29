import type { HealthSample } from '@capgo/capacitor-health'
import { describe, expect, it } from 'vitest'
import { vo2History } from './metrics'

describe('VO2 max history', () => {
  it('keeps the most recent valid reading per day in chronological order', () => {
    const sample = (date: string, value: number) => ({ endDate: date, value }) as HealthSample
    const a = new Date(2026, 11, 20, 10).toISOString()
    const b = new Date(2026, 11, 20, 12).toISOString()
    const c = new Date(2026, 11, 21, 12).toISOString()
    expect(vo2History([sample(c, 44), sample(a, 40), sample(b, 42), sample(c, 0), sample('invalid', 99)]))
      .toEqual([{ date: '2026-12-20', value: 42 }, { date: '2026-12-21', value: 44 }])
  })
})
