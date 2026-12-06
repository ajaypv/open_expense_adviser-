import { describe, expect, it } from 'vitest'
import { DEFAULT_STRIDE, distanceIn, kmText, strideOf } from './walkDistance'

const day = (i: number, steps: number | null, meters?: number | null) => ({ date: new Date(2026, 0, 1 + i), steps, meters })
/** 30 days, the last one today. */
const record = (f: (i: number) => { steps: number | null; meters?: number | null }) => Array.from({ length: 30 }, (_, i) => ({ ...day(i, null), ...f(i) }))

describe('strideOf', () => {
  it('is the metres a step over the days that have both', () => {
    expect(strideOf([day(0, 1000, 800), day(1, 1000, 700), day(2, 5000, null)])).toBeCloseTo(0.75)
  })

  it('is 0.75 m with nothing to learn it from, and when what was learned cannot be a stride', () => {
    expect(strideOf([day(0, 1000, null)])).toBe(DEFAULT_STRIDE)
    expect(strideOf([day(0, 1000, 5000)])).toBe(DEFAULT_STRIDE)
  })
})

describe('distanceIn', () => {
  it('uses the measured distance, and the steps for a day without one', () => {
    const days = record((i) => (i === 29 ? { steps: 4000, meters: 3000 } : i === 28 ? { steps: 2000 } : { steps: null }))
    const d = distanceIn(days, 7)
    // today 3.0 km measured, yesterday 2000 steps at the learned 0.75 m = 1.5 km
    expect(d.perDay).toHaveLength(7)
    expect(d.km).toBeCloseTo(4.5)
    expect(d.active).toBe(2)
    expect(d.avg).toBeCloseTo(2.25)
    expect(d.estimated).toBe(false)
  })

  it('says it is estimated when nothing was measured, and covers today, the week and the month', () => {
    const days = record((i) => ({ steps: 1000 * (i % 3 === 0 ? 0 : 4) }))
    expect(distanceIn(days, 1).perDay).toHaveLength(1)
    expect(distanceIn(days, 7).perDay).toHaveLength(7)
    const month = distanceIn(days, 30)
    expect(month.perDay).toHaveLength(30)
    expect(month.estimated).toBe(true)
    expect(month.km).toBeCloseTo((20 * 4000 * 0.75) / 1000)
  })

  it('is zero with no walking', () => {
    const d = distanceIn(record(() => ({ steps: null })), 30)
    expect(d.km).toBe(0)
    expect(d.avg).toBe(0)
    expect(d.active).toBe(0)
  })
})

describe('kmText', () => {
  it('writes one decimal, and none from 100 km', () => {
    expect(kmText(4.249)).toBe('4.2 km')
    expect(kmText(0)).toBe('0.0 km')
    expect(kmText(123.4)).toBe('123 km')
  })
})
