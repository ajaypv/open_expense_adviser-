import { describe, expect, it } from 'vitest'
import { fillFor } from './MonthTiles'

describe('fillFor', () => {
  it('is nothing for no steps, a little for some, and all of it a little past the goal', () => {
    expect(fillFor(0)).toBe(0)
    expect(fillFor(0.05)).toBeGreaterThan(18)
    expect(fillFor(1.1)).toBe(90)
    expect(fillFor(3)).toBe(90)
  })

  it('never goes down as the steps go up', () => {
    let last = -1
    for (let l = 0; l <= 1.5; l += 0.1) {
      expect(fillFor(l)).toBeGreaterThanOrEqual(last)
      last = fillFor(l)
    }
  })
})
